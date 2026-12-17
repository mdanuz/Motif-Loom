import { LAYOUTS, LAYOUT_GROUPS, layoutInfo, renderTile, seamReport, oklchToHex, extractPalette, newCanvas, TRIM_EDGES, TRIM_DEFAULTS, PATCH_SHAPES, PATCH_DEFAULTS, layoutIcon, patchIcon, edgeIcon, EFFECT_LABELS, RUG_EDGES, RUG_DEFAULTS, RING_DEFAULTS, CENTRE_DEFAULTS, CORNER_DEFAULTS, RUG_RATIOS, SCROLL_DEFAULTS, rugGeom } from "./engine.js";
import { MATERIAL_PRESETS, GROUND_TYPES, ZONE_TYPES, ZONE_CONTROLS, presetMaterial, materialOf, counts, ZONE_KEYS, ZONE_LABELS, MAX_SETS, zoneOf, fuzzOf, HAIRY } from "./material.js";
import { wireShowroom, openShowroom, addToShowroom, showroomState } from "./showroom.js";
import { createViewer, FLOORS, floorOf } from "./viewer3d.js";
import { applyGrads, gradsOn } from "./gradients.js";
import { makeZip, downloadBlob } from "./zip.js";
import { REAL_DEFAULTS, realOf, knotGrid, knotify, handmade, realColour, warpOf } from "./rugreal.js";
import { SHAPES, shapeSVG } from "./shapes.js";
import { generate, checkPalette, companions, tonal, gradientEnd, mixHex, hexToOklab } from "./colour.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

const PALETTES = [
  ["Black-Figure", "#b5562b", "#16110d", "#d9a066", "#7f3519"],
  ["Lapis & Gold", "#14305e", "#e0b84f", "#25549a", "#6d8dc3"],
  ["Pompeian", "#7a1f1d", "#e8d9b0", "#2a2422", "#b5892f"],
  ["Verdigris", "#2e6f66", "#d8cfae", "#1f4b46", "#8fae9c"],
  ["Faience", "#39b6b0", "#10343d", "#e9f0dc", "#1c7f8c"],
  ["Ravenna", "#c9962e", "#1b3a4b", "#efe0b3", "#7e2c2a"],
  ["Bone & Iron", "#ded4bf", "#26241f", "#9c9281", "#5e584c"],
  ["Tyrian", "#431a4f", "#e6c67b", "#7b2f7b", "#a37bb0"],
  ["Minoan Sea", "#e8dcc2", "#1f4f7a", "#c8553d", "#7fb0c2"],
  ["Basalt", "#2b2d30", "#b9b2a3", "#46494d", "#8a6a3f"],
  ["Malachite", "#123f2f", "#d4b86a", "#1d7a54", "#509e81"],
  ["Ochre Earth", "#c79a56", "#3a2415", "#e5c98f", "#8c5a2b"],
  // Ground, ink, fill A, fill B after the dyes and pigments of each tradition.
  ["Ajrakh", "#1d2b5c", "#f1e8d6", "#8e1f1f", "#141210"],
  ["Kente", "#e0a526", "#15130f", "#1f6b3a", "#b3261e"],
  ["Kolam", "#7b3b2a", "#f5efe2", "#9c4b33", "#d98c3a"],
  ["Bogolan", "#2b1d14", "#e9dcc0", "#c48a3a", "#6b4a2b"],
  ["Ndebele", "#f3efe6", "#161616", "#e0b21b", "#2a6fb3"],
  ["Kuba Raffia", "#d9c49a", "#211912", "#8a4b24", "#b98b4d"],
  ["Gzhel", "#f4f6fa", "#1d3f9a", "#4f73c6", "#9db3e3"],
  ["Khokhloma", "#141110", "#d6a634", "#b3261e", "#e2b85a"],
  ["Rushnyk", "#f2ece0", "#1a1716", "#b0201e", "#5b1210"],
  ["Mezen", "#efe2c4", "#1f1a17", "#a8321f", "#c9a36a"],
  ["Shibori Indigo", "#1e2f5e", "#e7ecf2", "#3b5a99", "#7f99c9"],
  ["Zellige", "#f0ebe0", "#1b2f4a", "#1f7a6d", "#c9a227"],
  ["Batik Sogan", "#e9dcc0", "#2a1a10", "#7a4a22", "#2d3550"],
  ["Fair Isle", "#efe6d2", "#2b2a3a", "#b4382d", "#3d6b8f"],
  ["Andean", "#b8322a", "#1d1a17", "#e2b23a", "#2f6a5a"],
  ["Jogakbo Ramie", "#ebe6d6", "#4b3f33", "#c9b98f", "#9fb3a6"],
  ["Chintz", "#f1e7d0", "#2e1f17", "#b33a2b", "#3f6f5a"],
  ["Sakura", "#f7ecec", "#3b2a2e", "#e6a1b2", "#7c9a6c"],
  ["Morris Garden", "#e6dec6", "#2b2a22", "#8c3b2a", "#4f6b3a"],
];
// American holidays, seasons and regions: ground, ink, fill A, fill B.
const US_PALETTES = [
  ["Christmas Classic", "#f4efe4", "#1d2a22", "#b3202a", "#2f6b3f"],
  ["Nordic Christmas", "#b81f2d", "#f4efe4", "#f3ece0", "#24543a"],
  ["Candy Cane", "#fbf7f2", "#7a1b22", "#d42a34", "#e9b8bd"],
  ["Evergreen & Gold", "#1f3a2c", "#e7c56a", "#2f5a40", "#b8862b"],
  ["Winter Frost", "#e9f1f6", "#1d3550", "#8fb3d1", "#c8d9e6"],
  ["Halloween Night", "#241a2e", "#0e0b10", "#f07a1a", "#a3d13a"],
  ["Pumpkin Patch", "#f3e6cc", "#2b1d14", "#e0731c", "#5d7a2e"],
  ["Candy Corn", "#fff6e3", "#3a2412", "#f08a24", "#f6c12a"],
  ["Harvest Table", "#efe1c6", "#3b2414", "#b5532a", "#c99a2e"],
  ["Autumn Leaves", "#f4ead8", "#3a2a1d", "#c4441f", "#d99a29"],
  ["Old Glory", "#f6f1e7", "#1f2a44", "#b22234", "#3c3b6e"],
  ["Fourth of July", "#0f1f4a", "#f5f3ee", "#c8102e", "#5a7bc7"],
  ["Faded Americana", "#e9dfcb", "#2b2b33", "#9c3b33", "#3f557a"],
  ["Valentine", "#fbeef0", "#5a1424", "#d72a4a", "#f29bb0"],
  ["Conversation Hearts", "#fff7f0", "#6b3a4a", "#f4a6b8", "#b7e0c9"],
  ["New Year's Eve", "#121212", "#d8b65a", "#c9c9c9", "#8a6d2e"],
  ["Mardi Gras", "#4b1f6f", "#f2d36b", "#2e8b3a", "#e8b923"],
  ["Shamrock", "#f3f2e6", "#1c3b25", "#2e8b46", "#c9a227"],
  ["Easter Pastels", "#fbf8f1", "#5b5470", "#f4b6c2", "#b5d8e8"],
  ["Spring Garden", "#f6f4e8", "#33402c", "#e88aa0", "#8fbf6a"],
  ["Fiesta", "#fff3d6", "#2a1a3a", "#e8336d", "#1fa3a3"],
  ["Dia de Muertos", "#1c1424", "#f6efe2", "#f28c1e", "#d83a8f"],
  ["Talavera", "#f6f1e4", "#1d3f8f", "#2f5fbf", "#e5a82a"],
  ["Hanukkah", "#f2f5fa", "#1a3a7a", "#3e6fc4", "#b9c4d4"],
  ["Kwanzaa", "#f1e6cf", "#161616", "#b5262b", "#1f6b35"],
  ["Juneteenth", "#f5f1ea", "#1f2f6b", "#c1272d", "#3b55a5"],
  ["Lunar New Year", "#b3171f", "#f4c542", "#e5482f", "#8a0f15"],
  ["Summer Picnic", "#fff8ec", "#2f3a3f", "#ef4b4b", "#57a95c"],
  ["Beach House", "#f4efe3", "#1f3a5a", "#6fa8c7", "#e9c98f"],
  ["Back to School", "#f6f1e3", "#232a3a", "#c8322b", "#e8b23a"],
  ["Quilt Calico", "#f3ead6", "#2e2a26", "#a83a32", "#3c5f86"],
  ["Amish Plain", "#23202e", "#0f0f15", "#6b2d5c", "#2f6e6a"],
  ["Pennsylvania Dutch", "#efe1b8", "#1e1b16", "#b7262a", "#2d6a3e"],
  ["New England Nautical", "#f5f2ea", "#14284b", "#b52a2a", "#2c4d80"],
  ["Western Bandana", "#9e1b1e", "#f3ece0", "#f3ece0", "#1b1b1b"],
  ["Southwest Desert", "#efd9b8", "#3b2a20", "#c8562e", "#4f8a7a"],
  ["Pacific Northwest", "#e8e4da", "#1b1d1a", "#8a2a22", "#2f4f3a"],
  ["Gulf Coast", "#fff6ea", "#24485a", "#f08a8f", "#3aa58f"],
  ["Southern Magnolia", "#c9d6c3", "#2e3a2a", "#fbf8f0", "#3d5d3a"],
  ["Aloha", "#f7efe0", "#173c34", "#e2483b", "#2f7a52"],
  ["Prairie", "#f3e9cf", "#3a2f1c", "#e0a923", "#7b8b3a"],
];
const US_PALETTE_START = PALETTES.length;
PALETTES.push(...US_PALETTES);
// Natural dyes, as old carpets were coloured: madder reds and pinks, indigo blues, weld yellows,
// walnut browns, greens from indigo over weld, cochineal crimson, and undyed wool. Never pure,
// a little warm and a little grey. Ground, ink, fill A, fill B.
const DYE_PALETTE_START = PALETTES.length;
PALETTES.push(
  ["Madder and Indigo", "#9b2d24", "#2a1c16", "#e8dcc0", "#26385e"],
  ["Indigo Field", "#1f2f52", "#241a16", "#e6d7b5", "#a3392c"],
  ["Weld and Madder", "#c4973f", "#2b1f17", "#9e3027", "#33485e"],
  ["Walnut and Ivory", "#e6dac0", "#3a2a1f", "#8a5a33", "#5f6f4f"],
  ["Cochineal Silk", "#8e1f3f", "#1d1520", "#ecdcc3", "#2e4a6b"],
  ["Undyed Wools", "#e9e0cd", "#3b2f27", "#a08c72", "#6e5d4c"],
  ["Madder Rose", "#c4706a", "#2a1c1a", "#efe3cc", "#3c4f70"],
  ["Indigo over Weld", "#e7dcc2", "#2b241d", "#56704a", "#b8862e"],
);

const DEFAULTS = {
  stamp: { x: 0.5, y: 0.5, scale: 0.8, rot: 0, flip: false, swap: false, clean: false, inkSlot: "ink" },
  band: { x: 0, y: 0.5, n: 4, rows: 2, yscale: 1, flip: false, swap: false, inkSlot: "ink" },
  cell: { x: 0, y: 0, n: 3, swap: false, inkSlot: "ink" },
};

const state = {
  catalog: [], review: {}, byId: new Map(), motifs: new Map(), filter: { q: "", kind: "cell" },
  mode: "color", repeat: 2, showSeams: false, activeLayer: 0, history: [], tile: null, rPage: 0,
  zoneTab: "ink", presetSet: "all", viewer: null, sawMaterial: false, brush: false, brushSize: 0.04, brushSoft: 0.6, brushEdit: false, selStroke: -1, brushHide: false, brushBusy: -1, groom: null, groomLen: 0.5, groomDens: 0.35, presets: [], sheet: [],
  genSvg: new Map(), genDown: false, variations: null,
};
const glMode = () => state.mode === "lit" || state.mode === "3d";
// Patches and round rugs are single decals: they do not tile, so seam checks do not apply.
const isDecal = () => !!(project?.patch?.on || project?.rug?.on);
let project = null;

function name(c) { return state.review[c.id]?.name || `${c.family} ${c.id.slice(1)}`; }
function approved() { return state.catalog.filter((c) => state.review[c.id]?.status === "approved"); }

// ---- Colour sets -------------------------------------------------------------------
// Each layer draws with one colour set. Set 1 is Ink, Fill A and Fill B; sets 2 and 3 add three
// more colours and three more material zones each, so layers can differ in colour and stitch.

const clone = (o) => JSON.parse(JSON.stringify(o));
const SET_SEEDS = [1, 5, 10]; // palettes that give sets 2 and 3 their starting colours
function setsUsed(p = project) {
  return 1 + Math.min(MAX_SETS - 1, Math.max(0, ...p.layers.map((l) => l.set || 0)));
}
// Give every set in use its colours and material zones (copied from set 1 the first time).
function ensureSets(p = project) {
  const sets = setsUsed(p);
  for (let k = 0; k < 3 * sets; k++) {
    if (p.palette.length < k + 2) p.palette.push(k < 3 ? "#808080" : PALETTES[SET_SEEDS[Math.floor(k / 3)]][2 + (k % 3)]);
    if (p.material?.ground && !p.material[ZONE_KEYS[k]]) p.material[ZONE_KEYS[k]] = clone(zoneOf(p.material, k));
  }
}
// A material preset applied to all sets, or to one set's zones only (set 1 also takes the ground).
function applyPreset(keep, key, target = "all") {
  const fresh = presetMaterial(key);
  if (target === "all") {
    const mat = { ...fresh, scale: keep.scale ?? 1, tileCm: keep.tileCm ?? 30, wear: keep.wear, strokes: keep.strokes };
    for (let k = 3; k < ZONE_KEYS.length; k++) if (keep[ZONE_KEYS[k]]) mat[ZONE_KEYS[k]] = clone(fresh[ZONE_KEYS[k % 3]]);
    return mat;
  }
  const s = +target, mat = { ...keep, preset: "custom" };
  if (s === 0) mat.ground = clone(fresh.ground);
  for (let c = 0; c < 3; c++) mat[ZONE_KEYS[3 * s + c]] = clone(fresh[ZONE_KEYS[c]]);
  return mat;
}
// Swap in a four-colour palette without losing the colours of sets 2 and 3.
const withExtras = (cols, old = project.palette) => [...cols, ...old.slice(cols.length)];

// ---- Live generated patterns ------------------------------------------------------
// A generated pattern with its own shape has the id "<library id>~<name:value,...>" (only the
// values that differ from the library). The server rebuilds it on request and caches it, so a
// saved project or sheet can hold any variant.
const baseId = (id) => id.split("~")[0];
const genOf = (id) => { const c = state.byId.get(baseId(id)); return c?.params?.length ? c : null; };
const thumbOf = (id) => state.genSvg.get(id) || `/data/svg/${baseId(id)}.svg`;
function paramsOf(id) {
  const c = genOf(id), out = {};
  if (!c) return out;
  for (const [k, , , , , d] of c.params) out[k] = d;
  for (const kv of (id.split("~")[1] || "").split(",")) {
    const [k, v] = kv.split(":");
    if (k in out) out[k] = +v;
  }
  return out;
}
function variantId(id, values) {
  const c = genOf(id);
  const diff = c.params.filter(([k, , , , , d]) => values[k] !== undefined && +values[k] !== d).map(([k]) => `${k}:${+(+values[k]).toFixed(4)}`);
  return diff.length ? `${c.id}~${diff.join(",")}` : c.id;
}
const snap = (v, lo, hi, step) => +Math.min(hi, Math.max(lo, lo + Math.round((v - lo) / step) * step)).toFixed(4);
// New shape values: amt 1 picks anywhere in each range; less nudges round the current values.
function randomParams(c, cur, amt = 1) {
  const out = { ...cur };
  for (const [k, , lo, hi, step] of c.params) {
    if (k === "seed") out[k] = 1 + Math.floor(Math.random() * 999);
    else if (amt >= 1) out[k] = snap(lo + Math.random() * (hi - lo), lo, hi, step);
    else if (Math.random() < 0.6) out[k] = snap(cur[k] + (Math.random() * 2 - 1) * amt * (hi - lo) * 0.4, lo, hi, step);
  }
  return out;
}

async function loadMotif(id) {
  if (state.motifs.has(id)) return state.motifs.get(id);
  let m;
  if (id.includes("~")) {
    try {
      const r = await fetch(`/api/gen?key=${encodeURIComponent(genOf(id)?.gen || "")}&p=${encodeURIComponent(id.split("~")[1])}`);
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      m = { ...j.motif, id }; // the engine caches shapes by motif id
      state.genSvg.set(id, URL.createObjectURL(new Blob([j.svg], { type: "image/svg+xml" })));
    } catch {
      // An older Studio server cannot rebuild patterns: show the library version instead.
      state.genDown = true;
      m = await loadMotif(baseId(id));
    }
  } else {
    m = await (await fetch(`/data/motifs/${id}.json`)).json();
  }
  if (typeof m.pic === "string") m.pic = await loadPicture(m.pic);
  state.motifs.set(id, m);
  return m;
}

// A plate kept as it is (its SVG or picture), drawn once to a canvas so every render after
// that is a plain image copy.
async function loadPicture(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const w0 = img.naturalWidth || 1000, h0 = img.naturalHeight || 1000, k = 2048 / Math.max(w0, h0);
  const c = document.createElement("canvas");
  c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c;
}

function pushHistory() {
  state.future = [];
  state.history.push(JSON.stringify(project));
  if (state.history.length > 80) state.history.shift();
}

// While a rug off the loom is being changed (the Showroom's Randomize), changes touch only it.
let offLoom = false;
function mutate(fn, structural = false) {
  if (offLoom) { fn(); return; }
  pushHistory();
  fn();
  if (structural) renderPanels();
  schedule();
  try { localStorage.setItem("motifloom.project", JSON.stringify(project)); } catch { /* preference only */ }
}

// ---- Rendering --------------------------------------------------------------------

let queued = false, seamTimer = 0;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(draw);
}

function draw() {
  queued = false;
  if (!project) return;
  if (glMode() && state.viewer) {
    const key = bakeKey();
    if (key !== bake.key) {
      bake.key = key;
      const now = performance.now();
      bake.lastReq = now;
      clearTimeout(bake.fullTimer);
      previewBake(true);
    }
  } else {
    // Flat is the clean design to work on; the knot grid, dye lots and wear show in Lit, 3D and exports.
    state.tile = state.liveDrag || state.mode === "color" ? renderTile(1024, state.mode, project, state.motifs)
      : realise(renderTile(1024, state.mode, project, state.motifs), 1024, state.mode);
    if (state.mode === "color") gradFlat(state.tile, 1024);
  }
  paintView();
  renderJobCard();
  renderRail();
  clearTimeout(seamTimer);
  seamTimer = setTimeout(updateSeam, 400);
}

// ---- Colour gradients ---------------------------------------------------------------------
// What the bake needs for the palette's colour gradients (gradients.js), or null when none is on.
// A rug or a patch is one piece, so a gradient runs right across it; a tile's repeats.
function gradInfo(proj = project) {
  return gradsOn(proj.colourGrads) ? { grads: proj.colourGrads, decal: !!(proj.rug?.on || proj.patch?.on) } : null;
}
// The flat view: each pixel goes by the nearest colour of the palette in use.
function gradFlat(canvas, n, proj = project) {
  const info = gradInfo(proj);
  if (!info) return;
  const g = canvas.getContext("2d"), img = g.getImageData(0, 0, n, n), d = img.data;
  const pal = proj.palette.slice(0, 1 + 3 * setsUsed(proj)), rgb = pal.map((h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16)));
  const memo = new Map();
  applyGrads(d, n, pal, info.grads, info.decal, (i) => {
    const o = i * 4;
    if (d[o + 3] < 8) return -1;
    const key = (d[o] << 16) | (d[o + 1] << 8) | d[o + 2];
    let z = memo.get(key);
    if (z === undefined) {
      let bd = Infinity;
      z = 0;
      rgb.forEach((c, j) => { const e = (c[0] - d[o]) ** 2 + (c[1] - d[o + 1]) ** 2 + (c[2] - d[o + 2]) ** 2; if (e < bd) { bd = e; z = j; } });
      memo.set(key, z);
    }
    return z;
  });
  g.putImageData(img, 0, 0);
}

// ---- Rug realism ------------------------------------------------------------------------
// What the rug's realism settings need (null when off, or not a rug): the settings, the rug's
// geometry as fractions of the texture, and the knot count. See rugreal.js.
function realInfo(proj = project) {
  if (!proj.rug?.on || (proj.rug.braid && proj.rug.shape !== "rect")) return null;
  const real = realOf(proj.rug);
  if (!real.on) return null;
  const R = { ...RUG_DEFAULTS, ...proj.rug }, g = rugGeom(1, 1, R);
  return { real, geom: { rect: g.rect, cx: g.cx, cy: g.cy, bx: g.bx, by: g.by }, kpsi: R.kpsi ?? 100, tileCm: proj.material?.tileCm ?? 30 };
}
// Apply it to a render, in place. Masks and pictures take the shape only (the worker adds the
// colour); a colour render takes everything.
function realise(canvas, n, mode, proj = project) {
  const info = realInfo(proj);
  if (!info) return canvas;
  const g = canvas.getContext("2d"), img = g.getImageData(0, 0, n, n), d = img.data;
  const grid = knotGrid(n, info.geom, info.kpsi, info.tileCm);
  if (info.real.knots) knotify(d, n, grid, info.real);
  handmade(d, n, info.geom, info.real);
  if (mode === "color") {
    // Each pixel's dye: the nearest colour in the palette.
    const pal = proj.palette.slice(0, 1 + 3 * setsUsed(proj)).map((h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16)));
    const memo = new Map();
    realColour(d, n, info.geom, info.real.knots ? grid : null, info.real, (i) => {
      const o = i * 4, k = (d[o] << 16) | (d[o + 1] << 8) | d[o + 2];
      let z = memo.get(k);
      if (z === undefined) {
        let bd = Infinity;
        z = 0;
        pal.forEach((c, j) => { const e = (c[0] - d[o]) ** 2 + (c[1] - d[o + 1]) ** 2 + (c[2] - d[o + 2]) ** 2; if (e < bd) { bd = e; z = j; } });
        memo.set(k, z);
      }
      return z;
    });
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

// ---- Material bake (runs in a worker) ---------------------------------------------

const bake = { worker: null, busy: false, again: false, seq: 0, key: "", last: null };

function bakeKey() {
  // What is being made (tile, patch, trim or rug, and their settings) changes the picture too.
  return JSON.stringify([project.layout, project.density, project.layers, project.palette, project.normalStrength, materialOf(project),
    project.rug?.on && project.rug, project.patch?.on && project.patch, project.trim?.on && project.trim, project.colourGrads]);
}

function runBake(worker, n, full = false, proj = project) {
  // One colour mask per colour set in use.
  const masks = [];
  for (let s = 0; s < setsUsed(proj); s++) masks.push(realise(renderTile(n, "mask", proj, state.motifs, s), n, "mask", proj).getContext("2d").getImageData(0, 0, n, n).data.buffer);
  // Plate pictures keep their own colours: their colour, and where they show, go along too.
  let pic = null;
  if (proj.layers.some((l) => !l.hidden && state.motifs.get(l.id)?.pic)) {
    const col = realise(renderTile(n, "color", proj, state.motifs), n, "shape", proj).getContext("2d").getImageData(0, 0, n, n).data;
    const cov = realise(renderTile(n, "picmask", proj, state.motifs), n, "shape", proj).getContext("2d").getImageData(0, 0, n, n).data;
    for (let i = 3; i < col.length; i += 4) col[i] = Math.min(col[i], cov[i - 3]);
    pic = col.buffer;
  }
  const id = ++bake.seq;
  return new Promise((resolve, reject) => {
    const on = (e) => {
      if (e.data.id !== id) return;
      worker.removeEventListener("message", on);
      worker.removeEventListener("error", fail);
      if (e.data.ok) resolve(e.data.out); else reject(new Error(e.data.error));
    };
    const fail = (e) => { worker.removeEventListener("message", on); reject(new Error(e.message || "The material worker stopped.")); };
    worker.addEventListener("message", on);
    worker.addEventListener("error", fail);
    worker.postMessage({ id, n, masks, pic, palette: proj.palette, material: materialOf(proj),
      strength: proj.normalStrength ?? 1, full, real: realInfo(proj), grads: gradInfo(proj) }, pic ? [...masks, pic] : masks);
  });
}

// While settings keep changing (a slider drag), bake at half size for quick feedback; once
// they settle, bake once more at full size. Stitch counts are per tile, so both match.
function previewBake(quick = false) {
  if (bake.busy) { bake.again = true; return; }
  bake.busy = true;
  const n = quick ? 512 : 1024, t0 = performance.now();
  const kind = project.rug?.on ? (isRect() ? "rect" : "round") : "tile"; // what this bake shows
  const flag = setTimeout(() => { $("bakeBusy").hidden = false; }, 120);
  runBake(bake.worker, n)
    .then((out) => { bake.last = out; bake.lastMs = Math.round(performance.now() - t0); state.mapsKind = kind; state.viewer.setMaps(out); if (glMode()) paintView(); })
    .catch((e) => { $("bakeBusy").textContent = "Material failed: " + e.message.split("\n")[0]; $("bakeBusy").hidden = false; console.error(e); })
    .finally(() => {
      clearTimeout(flag);
      bake.busy = false;
      if (bake.again) { bake.again = false; previewBake(true); }
      else if (quick) {
        // Full size once the changes have stopped for a moment.
        bake.fullTimer = setTimeout(() => { if (!bake.busy) previewBake(false); else bake.again = true; }, 350);
      }
      else if (!$("bakeBusy").textContent.startsWith("Material failed")) $("bakeBusy").hidden = true;
    });
}

function setMode(m) {
  state.mode = m;
  if (!["color", "lit", "3d"].includes(m)) $("pickHint").hidden = true;
  $("viewMode").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.mode === m));
  const map = $("mapsList").querySelector(`[data-mode="${m}"]`);
  $("mapsName").textContent = map ? map.textContent : "Maps";
  $("mapsMenu").querySelector("summary").classList.toggle("on", !!map);
  $("mapsList").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === map));
  const gl = glMode();
  // A rug previews as the rug being made; only tiles, patches and trims pick a model.
  $("shape3d").hidden = m !== "3d" || !!project.rug?.on;
  $("backdrop").hidden = !gl;
  $("floorMenu").hidden = m !== "3d" || !project.rug?.on;
  $("threads3d").hidden = m !== "3d" || !project.rug?.on;
  $("toShowroom").hidden = !project.rug?.on;
  $("threads3d").querySelectorAll("button").forEach((b) => b.classList.toggle("on", (b.dataset.t === "3d") === !!project.threads3d));
  renderFloorMenu();
  $("seamsLabel").hidden = gl;
  $("dragHint").title = m === "lit" ? "Drag to move the light" : m === "3d" ? "Drag to turn\nShift-drag moves the light\nScroll to zoom towards the pointer\nRight-drag to slide\nDouble-click to centre"
    : "Drag to move\nScroll to resize\nShift-scroll turns\nAlt-scroll line weight\nDouble-click or S: new seed\nR: Randomize\n[ and ]: pick a layer\nCtrl+Z / Ctrl+Y: undo, redo";
  if (state.brush) renderBrush(); // the brush hint differs between Lit and 3D
  schedule();
}

// The rug being made, as the 3D model takes it: its shape, outline, real size, knots and yarns.
function rugModel(rug = true, rect = isRect()) {
  const R = { ...RUG_DEFAULTS, ...project.rug }, ri = rug ? realInfo() : null, rl = ri?.real || null;
  // The model takes the drawn rug's hand-made outline (sides not quite straight, not quite round).
  const rugWarp = ri ? warpOf(ri.geom, rl) : null, rugWarpKey = rugWarp ? `${ri.geom.rect ? "rect" : "round"}:${rl.seed}:${(+rl.handmade).toFixed(3)}` : "";
  return { decal: rug, rugSize: R.size, rugRatio: rect ? R.ratio : 0, rugFringe: R.edge === "fringe" && !R.braid ? (rect ? R.fringe ?? RUG_DEFAULTS.fringe : Math.min(R.fringe ?? RUG_DEFAULTS.fringe, 0.25)) : 0,
    rugCm: rugLongCm(), rugWave: rl ? rl.wave : 0, rugCurl: rl && rect ? rl.curl : 0, rugWarp, rugWarpKey, tufts: rug ? tuftsOf(ri) : null,
    // The fringe's own colour, as engine.js draws it: the edge colour, or Fill A for plain ink.
    fringeColour: project.palette[{ ground: 0, ink: 2, f1: 2, f2: 3 }[R.edgeColour] ?? 2],
    edgeColour: project.palette[{ ground: 0, ink: 1, f1: 2, f2: 3 }[R.edgeColour] ?? 1], edgeYarn: rug && !R.braid && R.edge !== "none" };
}
// Runs fn with p as the project, for work on a rug other than the one on the loom.
function withProject(p, fn) {
  const was = project;
  project = p;
  try { return fn(); } finally { project = was; }
}

// ---- Showroom (showroom.js) -----------------------------------------------------------
let showWorker = null;
function showroomHooks() {
  const size = (p) => withProject(p, () => {
    const R = { ...RUG_DEFAULTS, ...p.rug }, w = R.size * (p.material?.tileCm ?? 190);
    return isRect() ? `${fmtCm(w)} × ${fmtCm(w * Math.min(1, Math.max(0.2, R.ratio)))}` : `${fmtCm(w)} across`;
  });
  const ready = async (p) => { await Promise.all(p.layers.map((l) => loadMotif(l.id))); return p; };
  return {
    project: () => project, isRug: (p) => !!p.rug?.on,
    view: (p) => withProject(p, () => rugModel()),
    bake: async (p) => { await ready(p); showWorker ||= new Worker("./material-worker.js", { type: "module" }); return runBake(showWorker, 1024, false, p); },
    title: (p) => (p.name || "My rug").replace(/_/g, " "),
    about: (p) => [size(p), p.rug.braid && p.rug.shape !== "rect" ? "Braided" : p.material?.preset === "flat" ? "" : MATERIAL_PRESETS[p.material?.preset]?.label, `${p.rug.kpsi ?? 100} knots / in²`].filter((x, i) => x && (i < 2 || (materialOf(p).ground?.type === "pile" && !p.rug.braid))).join(" · "),
    carpets: CARPETS.map((c) => ({ name: c.label, group: c.group, about: c.about, colours: c.colours, make: () => ready(starterProject(carpetStarter(c, true))) })),
    palettes: PALETTES.slice(DYE_PALETTE_START, DYE_PALETTE_START + 8).map(([name, ...colours]) => ({ name, colours })),
    recolour: (p, cols) => {
      const q = clone(p), [g, ink, a, b] = cols, sets = Math.ceil((q.palette.length - 1) / 3);
      // Every colour set is dyed from the same four, the fills changing places so sets stay apart.
      q.palette = [g, ...Array.from({ length: Math.max(1, sets) }, (_, s) => (s % 2 ? [ink, b, a] : [ink, a, b])).flat()];
      return q;
    },
    // Randomize run on a copy of p, as the Studio's would on it (the Keep ticks count), the loom left as it was.
    randomize: async (p) => {
      if (offLoom) throw new Error("busy");
      const was = project, keep = { activeLayer: state.activeLayer, paletteName: state.paletteName, variations: state.variations, recipe: state.recipe };
      offLoom = true; project = clone(p);
      try { await ready(project); await randomize(); return clone(project); }
      finally { project = was; offLoom = false; Object.assign(state, keep); }
    },
    edit: (p) => { pushHistory(); project = p; state.activeLayer = 0; state.paletteName = null; setView("studio"); ready(p).then(() => { renderPanels(); schedule(); persist(); setMode(state.mode); }); },
  };
}

function paintView() {
  const wrap = $("canvasWrap");
  const gl = glMode() && state.viewer;
  const cv = gl ? $("gl") : $("view");
  $("view").hidden = !!gl;
  $("gl").hidden = !gl;
  if (!gl) { $("brushLayer").hidden = true; if (state.viewer) state.viewer.view.brush = false; }
  // Room above and below for the floating view bar and the corner controls.
  const side = Math.max(120, Math.floor(Math.min(wrap.clientWidth - 32, wrap.clientHeight - 112)));
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const px = Math.round(side * dpr);
  // The 3D view fills the whole stage (the model sits in a room, not a square); the flat and
  // lit views stay square, since they show the tile itself.
  const full = gl && state.mode === "3d";
  cv.classList.toggle("fill", full);
  if (full) {
    const fw = Math.round(wrap.clientWidth * dpr), fh = Math.round(wrap.clientHeight * dpr);
    if (cv.width !== fw || cv.height !== fh) { cv.width = fw; cv.height = fh; cv.style.width = cv.style.height = ""; }
  } else if (cv.width !== px || cv.height !== px) { cv.width = cv.height = px; cv.style.width = cv.style.height = side + "px"; }
  if (gl) {
    // The model follows what is being made (a rug is always shown as the rug), and changes
    // only once the material for it is baked, so a new model never wears the old picture.
    const kind = state.mapsKind || (project.rug?.on ? (isRect() ? "rect" : "round") : "tile");
    const rug = kind !== "tile", rect = kind === "rect", R = { ...RUG_DEFAULTS, ...project.rug };
    const shape = rug ? "rug" : !state.shape || state.shape === "rug" ? "cloth" : state.shape;
    if (state.viewer.view.shape !== shape) state.viewer.setShape(shape);
    Object.assign(state.viewer.view, { mode: state.mode, repeat: isDecal() ? 1 : state.repeat, relief: !!project.threads3d,
      floor: floorOn(), floorKind: project.floorKind || "oak", floorScale: project.floorScale || 1 }, rugModel(rug, rect));
    applyGroom();
    glHighlight(false);
    state.viewer.render();
    drawBrush();
    return;
  }
  if (!state.tile) return;
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, px, px); // trims are transparent outside the strip
  // A rug lies on the design table, a little smaller than the canvas, with a soft shadow.
  const k = viewScale(), off = (px * (1 - k)) / 2;
  cv.classList.toggle("loom", k < 1);
  const r = isDecal() ? 1 : state.repeat, t = (px * k) / r;
  ctx.imageSmoothingQuality = "high";
  const paint = () => {
    for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) {
      const x0 = Math.round(off + i * t), y0 = Math.round(off + j * t);
      ctx.drawImage(state.tile, x0, y0, Math.round(off + (i + 1) * t) - x0, Math.round(off + (j + 1) * t) - y0);
    }
  };
  if (k < 1) drawRugShadow(ctx, px, dpr, paint); else paint();
  if (rugLive()) {
    // The picked part keeps a quiet outline; the part under the pointer is washed and outlined.
    const act = project.layers[state.activeLayer];
    if (act?.role && act.role !== "field" && state.hoverPart?.i !== state.activeLayer) drawRugPart(ctx, px, { i: state.activeLayer, role: act.role }, true);
    if (state.hoverPart) drawRugPart(ctx, px, state.hoverPart);
  }
  if (state.showSeams && r > 1) {
    ctx.strokeStyle = "#ffffffb0";
    ctx.lineWidth = Math.max(1, dpr);
    ctx.setLineDash([6 * dpr, 6 * dpr]);
    ctx.beginPath();
    for (let i = 1; i < r; i++) {
      const p = Math.round(i * t) + 0.5;
      ctx.moveTo(p, 0); ctx.lineTo(p, px); ctx.moveTo(0, p); ctx.lineTo(px, p);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// A rug in the flat view is drawn a little smaller than the canvas, with room round it for its
// shadow and the outlines of picked parts.
const RUG_VIEW_SCALE = 0.86;
const viewScale = () => (project.rug?.on ? RUG_VIEW_SCALE : 1);
// The rug on the design table: drawn with a soft shadow under it, nothing else round it.
function drawRugShadow(ctx, px, dpr, draw) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.28)";
  ctx.shadowBlur = 18 * dpr;
  ctx.shadowOffsetY = 6 * dpr;
  draw();
  ctx.restore();
}

// ---- Job card and yarn rail ---------------------------------------------------------
// The job card: what a workshop needs to know about the piece, at a glance, with the size and
// knot count editable here. The yarn rail: the colours in use as skeins under the loom; click one
// to re-dye it. Both rebuild only when what they show changes.
let jobKey = "", railKey = "";
const fmtCm = (v) => (v >= 100 ? Math.round(v) : +v.toFixed(1)) + " cm";
function knotWords(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + " million knots";
  return Math.round(n / 1000) * 1000 >= 1000 ? Math.round(n / 1000).toLocaleString() + " thousand knots" : Math.round(n) + " knots";
}
function goTab(t) { $("panelTabs").querySelector(`[data-tab=${t}]`)?.click(); }
function renderJobCard() {
  secNote("secMake", pieceSummary()); // the piece's summary line follows every change, sliders included
  const box = $("jobCard");
  const kind = makeKind(), rug = !!project.rug?.on, rect = isRect(), R = { ...RUG_DEFAULTS, ...project.rug };
  const mat = materialOf(project), tileCm = project.material?.tileCm ?? 30;
  const yarns = new Set(project.palette.slice(0, 1 + 3 * setsUsed()).map((c) => c.toLowerCase())).size;
  const w = rug ? R.size * tileCm : tileCm, h = rect ? w * Math.min(1, Math.max(0.2, R.ratio)) : w;
  const kpsi = R.kpsi ?? 100;
  const key = JSON.stringify([kind, w, h, kpsi, mat.preset, R.edge, R.braid, yarns, state.paletteName, project.name]);
  if (key === jobKey) return;
  jobKey = key;
  const label = MATERIAL_PRESETS[mat.preset]?.label ?? (mat.preset?.startsWith("saved:") ? mat.preset.slice(6) : "Custom");
  const sizeText = rug ? (rect ? `${fmtCm(w)} × ${fmtCm(h)}` : `${fmtCm(w)} across`) : fmtCm(w);
  const num = (value, min, max, step, onset, title) => {
    const i = el("input", { type: "number", value: +(+value).toFixed(1), min, max, step, title });
    i.onchange = () => { const v = +i.value; if (v >= min && v <= max) mutate(() => onset(v), true); else i.value = +(+value).toFixed(1); };
    return i;
  };
  const rows = [];
  const row = (k, ...v) => rows.push(el("dt", { textContent: k }), el("dd", {}, ...v));
  row("Making", MAKES[kind]);
  row(rug ? "Width" : "Tile", num(w, 5, rug ? Math.round(400 * R.size) : 400, 1, (v) => { project.material = { ...project.material, tileCm: rug ? v / R.size : v }; }, rug ? "Width of the rug in cm" : "Width of one tile in cm"), " cm",
    rect ? el("span", { className: "sub", textContent: `by ${fmtCm(h)}` }) : "");
  if (rug) {
    // Knots are counted on the body, inside any fringe.
    const G = rugGeom(RN, RN, R), bw = ((2 * G.bx) / RN) * tileCm, bh = ((2 * G.by) / RN) * tileCm;
    const area = rect ? (bw / 2.54) * (bh / 2.54) : Math.PI * (bw / 2 / 2.54) ** 2; // square inches
    row("Knots", num(kpsi, 16, 1600, 4, (v) => { project.rug = { ...project.rug, kpsi: v }; }, "Knots per square inch: about 60 for a village rug, 120–200 for a city rug, 400 and up for fine silk"), " / in²",
      el("span", { className: "sub", textContent: "≈ " + knotWords(area * kpsi) }));
  }
  const matBtn = el("button", { className: "lnk", type: "button", textContent: label, title: "Change it under Material" });
  matBtn.onclick = () => goTab("material");
  row(rug ? "Pile" : "Material", matBtn);
  if (rug) row("Edge", R.braid && !rect ? "Braided" : { fringe: "Fringe", binding: "Bound", none: "Cut" }[R.edge] || R.edge);
  const yarnBtn = el("button", { className: "lnk", type: "button", textContent: `${yarns} colour${yarns === 1 ? "" : "s"}`, title: "Change them under Colour" });
  yarnBtn.onclick = () => goTab("colour");
  row("Yarns", yarnBtn);
  box.replaceChildren(el("summary", {}, el("b", { textContent: "Job card" }), el("span", { textContent: state.paletteName || sizeText })), el("dl", {}, ...rows));
}
function renderRail() {
  const host = $("yarnRail");
  const n = 1 + 3 * setsUsed(), pal = project.palette.slice(0, n);
  const key = pal.join() + state.mode;
  if (key === railKey) return;
  railKey = key;
  const labels = ["Ground", ...ZONE_LABELS];
  const skein = (i) => {
    const b = el("button", { className: "skein", type: "button", title: `${labels[i]} · ${pal[i]} · click to re-dye`, ariaLabel: `Re-dye ${labels[i]}` });
    b.style.setProperty("--c", pal[i]);
    b.draggable = true;
    b.ondragstart = (e) => { e.dataTransfer.setData("text/x-yarn", String(i)); e.dataTransfer.effectAllowed = "copy"; };
    b.onclick = () => {
      goTab("colour");
      const input = $("swatches").querySelectorAll("input[type=color]")[i];
      if (input) { input.scrollIntoView({ block: "nearest" }); input.click(); }
    };
    return b;
  };
  const parts = [el("span", { className: "raillabel", textContent: "Yarn" }), el("div", { className: "set" }, el("span", { className: "setname", textContent: "Ground" }), skein(0))];
  for (let s = 0; s < setsUsed(); s++) {
    parts.push(el("div", { className: "set" }, el("span", { className: "setname", textContent: setsUsed() > 1 ? `Set ${s + 1}` : "Pattern" }), skein(1 + 3 * s), skein(2 + 3 * s), skein(3 + 3 * s)));
  }
  parts.push(el("span", { className: "railnote", textContent: state.mode === "color" ? "Drag a skein onto the rug to dye that part · click to mix a new colour" : "Click a skein to mix a new colour" }));
  host.replaceChildren(...parts);
}

function updateSeam() {
  const pill = $("seam");
  // A patch or rug is one decal: repeats and tile edges mean nothing for it.
  $("previewRepeat").hidden = isDecal();
  $("seamsLabel").hidden = isDecal() || glMode();
  if (isDecal()) { pill.textContent = project.rug?.on ? (isRect() ? "Rectangle rug" : "Round rug") : "Patch"; pill.className = "pill"; pill.title = "A single decal: it does not tile."; return; }
  const s = seamReport(project, state.motifs, 512); // exports re-check at full size
  pill.textContent = s.ok ? "Seamless" : "Seam visible";
  pill.className = "pill " + (s.ok ? "ok" : "fail");
  pill.title = `Half-tile wrap test: ${(s.bad * 100).toFixed(3)}% of edge pixels differ, mean difference ${s.mean.toFixed(2)} of 255`;
}

// ---- Panels -----------------------------------------------------------------------

// The library in four tabs (Patterns, Motifs, Borders, Mine), each grouped by family in folding
// sections. A section draws its cards only when opened, and a page at a time, so the 2,700 Petrie
// motifs stay quick. Typing in search looks through every tab at once.
const LIB_PAGE = 48;
const libOpen = new Set();
function libKindOf(c) { return c.user ? "mine" : c.kind; }
function libMatch(c, kind, needle) {
  if (needle) return name(c).toLowerCase().includes(needle) || c.family.toLowerCase().includes(needle);
  return kind === "mine" ? !!c.user : !c.user && c.kind === kind;
}
function libCard(c, active) {
  const title = c.user ? `${name(c)} · your artwork`
    : c.rug ? `${name(c)} · ${c.book}, plate ${c.page} · on a rug it goes to the ${{ centre: "centre", corner: "corners", ring: "border", whole: "whole rug, in the plate's own colours" }[c.rug]}`
    : c.book ? `${name(c)} · ${c.book}, page ${c.page}`
    : `${name(c)} · ${c.family}${c.page ? ` · page ${c.page}` : " · generated"}`;
  const b = el("div", { className: "card" + (c.id === active ? " on" : ""), title, tabIndex: 0, role: "button" },
    el("img", { src: `/data/svg/${c.id}.svg`, alt: name(c), loading: "lazy" }));
  if (c.user) {
    const del = el("button", { className: "del", textContent: "✕", title: "Remove from library", ariaLabel: `Remove ${name(c)}` });
    del.onclick = (e) => { e.stopPropagation(); removeArtwork(c); };
    b.append(del);
  }
  b.dataset.id = c.id;
  b.onclick = () => setLayerMotif(c.id);
  b.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setLayerMotif(c.id); } };
  return b;
}
// The pattern book's chapters: the sixty-odd families sorted the way a designer looks for them.
// The first chapter a family matches wins; families no chapter takes show under All only.
const CHAPTERS = [
  { key: "all", label: "All" },
  { key: "carpets", label: "Carpets", colour: "#a8322b", test: (f) => /^Carpets:|Rug Pieces/.test(f) },
  { key: "world", label: "World ornament", colour: "#2d4f8a", test: (f) => /^(Egyptian|Greek|Assyrian|Persian|Indian|Hindoo|Chinese|Arabian|Arabesque|Moresque|Turkish|Byzantine|Medieval|Renaissance|Elizabethan|Pompeian|Savage|Celtic|Islamic|Japanese)/.test(f) },
  { key: "geometry", label: "Geometry", colour: "#b8862b", test: (f) => /Geometry|Tilings|Voronoi|Procedural|Lattices|Knots|Key Patterns|Circles|Spirals|Crosses|Chequers|Triangles|Steps|Metopes|Skirls|Stained|Shields|Emblems/.test(f) },
  { key: "nature", label: "Nature", colour: "#3f6b45", test: (f) => /Florals|Natural|Plants|Palmette|Nature|Figures|Rosettes|Festoons/.test(f) },
  { key: "textile", label: "Textiles", colour: "#8c3a5e", test: (f) => /Textiles|Batik|Quilt|Knits|Twists|Waves, Mats/.test(f) },
  { key: "places", label: "Seasons and places", colour: "#2f6f73", test: (f) => /^US (Holiday|Season|Region)/.test(f) },
];
const chapterOf = (family) => CHAPTERS.find((c) => c.test?.(family))?.key || "";
function renderChapters(kind, needle, pool) {
  const host = $("chapters");
  if (kind === "mine" || needle) { host.hidden = true; return; }
  host.hidden = false;
  const have = new Set(pool.map((c) => chapterOf(c.family)));
  const cur = state.filter.chapter || "all";
  host.replaceChildren(...CHAPTERS.filter((c) => c.key === "all" || have.has(c.key)).map((c) => {
    const b = el("button", { className: "ribbon" + (c.key === cur ? " on" : ""), type: "button", textContent: c.label });
    if (c.colour) b.style.setProperty("--rc", c.colour);
    b.onclick = () => {
      state.filter.chapter = c.key;
      try { localStorage.setItem("motifloom.chapter", c.key); } catch { /* preference only */ }
      renderLibrary();
      $("library").scrollTop = 0;
    };
    return b;
  }));
}
function renderLibrary() {
  const lib = $("library");
  const { q } = state.filter, kind = state.filter.kind || "cell";
  const needle = q.trim().toLowerCase();
  if (state.filter.chapter === undefined) { try { state.filter.chapter = localStorage.getItem("motifloom.chapter") || "all"; } catch { state.filter.chapter = "all"; } }
  const pool = approved().filter((c) => libMatch(c, kind, needle));
  renderChapters(kind, needle, pool);
  let chapter = !needle && kind !== "mine" ? state.filter.chapter : "all";
  if (chapter !== "all" && !pool.some((c) => chapterOf(c.family) === chapter)) chapter = "all"; // not in this tab
  const items = chapter === "all" ? pool : pool.filter((c) => chapterOf(c.family) === chapter);
  const active = baseId(project.layers[state.activeLayer]?.id || "");
  const activeFam = state.byId.get(active)?.family;
  const groups = new Map();
  for (const c of items) {
    const key = c.user ? "Your artwork" : c.family;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }
  const keys = [...groups.keys()].sort((x, y) => groups.get(y).length - groups.get(x).length);
  const tag = (k) => kind + ":" + k; // open sections are remembered per tab
  if (!needle && keys.length && !keys.some((k) => libOpen.has(tag(k)))) libOpen.add(tag(groups.has(activeFam) ? activeFam : keys[0]));
  lib.replaceChildren(...keys.map((k) => {
    const list = groups.get(k);
    const open = !!needle || libOpen.has(tag(k)) || keys.length === 1;
    const sec = el("details", { className: "libgroup", open });
    const grid = el("div", { className: "libgrid" });
    let shown = 0;
    const more = el("button", { className: "ghost small wide libmore", type: "button" });
    const page = () => {
      grid.append(...list.slice(shown, shown + LIB_PAGE).map((c) => libCard(c, active)));
      shown = Math.min(list.length, shown + LIB_PAGE);
      more.hidden = shown >= list.length;
      more.textContent = `Show ${Math.min(LIB_PAGE, list.length - shown)} more of ${list.length - shown}`;
    };
    more.onclick = page;
    sec.append(el("summary", {}, el("span", { textContent: chapter === "carpets" ? k.replace(/^Carpets: /, "") : k }), el("span", { className: "n", textContent: list.length })), grid, more);
    const fill = () => { if (!shown) page(); };
    if (open) fill();
    sec.ontoggle = () => { if (needle) { if (sec.open) fill(); return; } if (sec.open) { libOpen.add(tag(k)); fill(); } else libOpen.delete(tag(k)); };
    return sec;
  }));
  if (!items.length) lib.append(el("p", { className: "hint", textContent: kind === "mine" && !needle ? "Nothing imported yet. Use Import artwork above." : "Nothing matches." }));
}

// ---- Artwork import ---------------------------------------------------------------

async function rasterise(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("The browser could not read that file."));
      i.src = url;
    });
    const svg = /svg/.test(file.type) || /\.svg$/i.test(file.name);
    let w = img.naturalWidth || 1200, h = img.naturalHeight || 1200;
    const s = svg ? 1600 / Math.max(w, h) : Math.min(1, 2400 / Math.max(w, h));
    w = Math.max(1, Math.round(w * s));
    h = Math.max(1, Math.round(h * s));
    const c = newCanvas(w, h);
    c.getContext("2d").drawImage(img, 0, 0, w, h);
    return blobOf(c);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function setKindFilter(k) {
  state.filter.kind = k;
  $("kindFilter").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.kind === k));
  renderLibrary();
}

function wireImport() {
  const form = $("importForm"), file = $("importFile"), status = $("importStatus"), go = $("importGo");
  $("importToggle").onclick = () => {
    form.hidden = !form.hidden;
    $("importToggle").setAttribute("aria-expanded", String(!form.hidden));
  };
  const zone = $("dropZone");
  zone.ondragover = () => zone.classList.add("over");
  zone.ondragleave = zone.ondrop = () => zone.classList.remove("over");
  file.onchange = () => {
    const f = file.files[0];
    zone.querySelector("img")?.remove();
    go.disabled = !f;
    if (!f) { $("dropText").textContent = "Choose or drop a PNG, JPG or SVG"; return; }
    $("dropText").textContent = f.name;
    const img = el("img", { alt: "" });
    img.src = URL.createObjectURL(f);
    img.onload = () => URL.revokeObjectURL(img.src);
    zone.prepend(img);
    if (!$("importName").value) $("importName").value = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 60);
    status.textContent = "";
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = file.files[0];
    if (!f) return;
    go.disabled = true;
    status.textContent = "Tracing…";
    try {
      const q = new URLSearchParams({ name: $("importName").value || "My artwork", mode: $("importMode").value,
        colours: $("importColours").value, sharp: $("importSharp").checked ? "1" : "0" });
      const res = await fetch(`/api/import?${q}`, { method: "POST", body: await rasterise(f) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "The server refused the image.");
      const c = j.entry;
      state.catalog.unshift(c);
      state.byId.set(c.id, c);
      state.review[c.id] = { status: "approved", name: c.name };
      await loadMotif(c.id);
      setKindFilter("mine");
      await setLayerMotif(c.id);
      if ($("importPalette").checked) {
        const k = j.colours, p = project.palette;
        mutate(() => { project.palette = [k.ground ?? p[0], k.ink ?? p[1], k.f1 ?? p[2], k.f2 ?? p[3]]; }, true);
      }
      const zones = j.zones === 1 ? "line art (enclosed areas become fills)" : `${j.zones} colours: Ink${j.zones > 1 ? ", Fill A" : ""}${j.zones > 2 ? ", Fill B" : ""}`;
      let msg = `Imported "${c.name}" as ${c.kind === "cell" ? "a seamless tile" : "a motif"} with ${zones}.`;
      if (j.mismatch != null && j.mismatch > 0.15)
        msg += ` Its left and right or top and bottom edges don't match, so the pattern breaks where tiles meet. Draw it as a repeat, or import it as a Motif.`;
      status.textContent = msg;
      file.value = "";
      $("importName").value = "";
      zone.querySelector("img")?.remove();
      $("dropText").textContent = "Choose or drop a PNG, JPG or SVG";
    } catch (err) {
      status.textContent = "Import failed: " + err.message;
      go.disabled = false;
    }
  };
}

async function removeArtwork(c) {
  if (project.layers.some((l) => l.id === c.id)) {
    $("importStatus").textContent = `"${name(c)}" is used by a layer. Remove or change that layer first.`;
    $("importForm").hidden = false;
    return;
  }
  if (!confirm(`Remove "${name(c)}" from the library? Its traced files are deleted. The original image you imported is not touched.`)) return;
  const res = await fetch("/api/import/remove", { method: "POST", body: JSON.stringify({ id: c.id }) });
  if (!res.ok) { alert("Could not remove it: " + ((await res.json()).error || res.status)); return; }
  state.catalog = state.catalog.filter((x) => x.id !== c.id);
  state.byId.delete(c.id);
  delete state.review[c.id];
  renderLibrary();
}

async function setLayerMotif(id) {
  const m = await loadMotif(id);
  const piece = project.rug?.on && state.byId.get(id)?.rug;
  if (piece && placeRugPiece(id, m, piece)) return;
  mutate(() => {
    // Swapping the motif keeps the layer: its place on the rug (field, centre, ring and its
    // edges), colours, set, line weight, finish and scroll. Settings that only mean something
    // for one kind (a stamp's scale, a band's rows) carry over when the kind is the same.
    const prev = project.layers[state.activeLayer];
    const prevKind = prev && state.motifs.get(prev.id)?.kind;
    let base;
    if (prev && prevKind === m.kind) {
      base = { ...prev, id };
    } else {
      const own = new Set(["x", "y", "scale", "rot", "n", "rows", "yscale", "clean"]);
      const keep = prev ? Object.fromEntries(Object.entries(prev).filter(([k]) => !own.has(k))) : {};
      base = { ...DEFAULTS[m.kind], ...keep, id };
      if (m.kind === "stamp") {
        const L = LAYOUTS[project.layout];
        base.x = L.pos[0]; base.y = L.pos[1]; base.scale = L.scale;
      }
    }
    if (!m.clean) delete base.clean;
    if (m.kind === "cell") delete base.flip;
    project.layers[state.activeLayer] = base;
    // A rug's field picked on the canvas is one part, however many layers made it: the new
    // pattern becomes the whole field, so nothing of the old one is left showing through.
    if (project.rug?.on && !$("pickHint").hidden && (base.role || "field") === "field") {
      const keepAt = state.activeLayer;
      project.layers = project.layers.filter((q, i) => i === keepAt || (q.role || "field") !== "field");
      state.activeLayer = project.layers.indexOf(base);
    }
  }, true);
  if (!$("pickHint").hidden) showPick(state.activeLayer);
}

function slider(host, label, value, min, max, step, onInput, fmt = (v) => v) {
  const id = "s" + Math.random().toString(36).slice(2, 8);
  const out = el("output", { textContent: fmt(value) });
  const input = el("input", { type: "range", id, min, max, step, value });
  let started = false;
  input.oninput = () => {
    const v = parseFloat(input.value);
    if (!started) { pushHistory(); started = true; }
    out.textContent = fmt(v);
    onInput(v);
    schedule();
    persist();
  };
  input.onchange = () => { started = false; };
  host.append(el("div", { className: "slider" }, el("label", { htmlFor: id, textContent: label }), input, out));
}

function persist() {
  try { localStorage.setItem("motifloom.project", JSON.stringify(project)); } catch { /* preference only */ }
}

function toggle(host, label, value, onChange) {
  const input = el("input", { type: "checkbox", checked: value });
  input.onchange = () => mutate(() => onChange(input.checked), true);
  host.append(el("label", { className: "check" }, input, " " + label));
}

// ---- Quiet panels: notes behind an "i", sections that fold ----------------------------
// An "i" that shows its note on hover or focus, so explanations stay out of the way until wanted.
function info(text) {
  const b = el("button", { type: "button", className: "info", textContent: "i", ariaLabel: "About this", hidden: !text });
  b.dataset.tip = text || "";
  b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); };
  return b;
}
// Puts a note behind an "i" on the last label (or fold title) in host, where a line of grey
// text used to sit under the controls.
function hintTip(host, text) {
  const spots = host.querySelectorAll(":scope > .field > label, :scope > .slider > label, :scope > .toggles > label, :scope > summary, :scope > .row > h3");
  (spots[spots.length - 1] || host).append(info(text));
}
// Adds an "i" with this note to a label, heading or fold title.
function tipOn(target, text) {
  if (target && text) target.append(info(text));
  return target;
}
// One floating note for every [data-tip], placed under (or above) the "i" and kept on screen.
function wireTips() {
  const box = el("div", { className: "tipbox", role: "tooltip", hidden: true });
  document.body.append(box);
  let cur = null;
  const show = (t) => {
    if (!t.dataset.tip) return;
    cur = t; box.textContent = t.dataset.tip; box.hidden = false;
    const r = t.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    box.style.top = (r.bottom + 6 + h > innerHeight - 8 ? r.top - h - 6 : r.bottom + 6) + "px";
  };
  const hide = () => { cur = null; box.hidden = true; };
  document.addEventListener("pointerover", (e) => { const t = e.target.closest?.(".info[data-tip]"); if (t) { if (t !== cur) show(t); } else if (cur) hide(); });
  document.addEventListener("focusin", (e) => { if (e.target.matches?.(".info[data-tip]")) show(e.target); else if (cur) hide(); });
  document.addEventListener("scroll", hide, true);
}
// Every panel section folds from its title; the title keeps a short note of the current choice,
// so a folded section still says what it holds. Folded sections are remembered in this browser.
// Some sections start folded (the piece's own settings, behind its one-line summary) until opened.
const FOLD_KEY = "motifloom.sectionFolds", FOLDED_FIRST = new Set(["secMake"]);
let foldPrefs = {};
function wireSectionFolds() {
  try {
    foldPrefs = JSON.parse(localStorage.getItem(FOLD_KEY) || "null")
      || Object.fromEntries(JSON.parse(localStorage.getItem("motifloom.folded") || "[]").map((id) => [id, true]));
  } catch { /* preference only */ }
  // The job card starts folded; opening it is remembered like a section.
  const jc = $("jobCard");
  try { jc.open = localStorage.getItem("motifloom.jobOpen") === "1"; } catch { /* preference only */ }
  jc.ontoggle = () => { try { localStorage.setItem("motifloom.jobOpen", jc.open ? "1" : "0"); } catch { /* preference only */ } };
  for (const sec of document.querySelectorAll(".right > section[id]")) {
    const head = sec.firstElementChild, h2 = head.querySelector("h2");
    const sh = el("div", { className: "sechead", tabIndex: 0, role: "button" });
    h2.replaceWith(sh);
    sh.append(h2, el("span", { className: "secnote" }), info(""));
    const set = (on) => { sec.classList.toggle("folded", on); sh.ariaExpanded = String(!on); };
    set(foldPrefs[sec.id] ?? FOLDED_FIRST.has(sec.id));
    const flip = () => {
      const on = !sec.classList.contains("folded");
      set(on);
      foldPrefs[sec.id] = on;
      try { localStorage.setItem(FOLD_KEY, JSON.stringify(foldPrefs)); } catch { /* preference only */ }
    };
    sh.onclick = flip;
    sh.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } };
  }
}
// The note beside a section title, and the text behind its "i".
function secNote(id, text) { const n = $(id)?.querySelector(".secnote"); if (n) n.textContent = text || ""; }
function secTip(id, text) {
  const i = $(id)?.querySelector(".sechead .info");
  if (i) { i.dataset.tip = text || ""; i.hidden = !text; }
}

const braided = () => !!project.rug?.on && !!project.rug.braid && !isRect();
const RUG_PLACED = ["ring", "centre", "corner", "whole"];

// ---- Pop-ups over the canvas: the repeat picker and the carpet styles ------------------
// One at a time; Escape, the close button or a click outside closes it. Openers carry
// data-pop, so clicking one again toggles it rather than closing and reopening.
let popFor = null;
function openPop(key, title, build) {
  if (popFor === key) { closePop(); return; }
  document.querySelectorAll("details.menu[open], details.keep[open]").forEach((d) => { d.open = false; });
  $("popTitle").textContent = title;
  const body = $("popBody");
  body.replaceChildren();
  build(body);
  $("pop").hidden = false;
  popFor = key;
  body.querySelector(".on")?.scrollIntoView({ block: "nearest" });
}
function closePop() { $("pop").hidden = true; popFor = null; }
function wirePop() {
  $("popClose").onclick = closePop;
  document.addEventListener("pointerdown", (e) => {
    if (popFor && !$("pop").contains(e.target) && !e.target.closest?.("[data-pop], .tipbox")) closePop();
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && popFor && !document.querySelector("dialog[open]")) { e.preventDefault(); closePop(); }
  });
}
// The repeat picker: every layout, grouped, drawn by the real engine.
function layoutPicker(body) {
  const grid = el("div", { className: "layouts" });
  grid.append(...LAYOUT_GROUPS.flatMap(([group, items]) => [
    el("div", { className: "grouphead", textContent: group }),
    ...Object.keys(items).map((key) => {
      const L = LAYOUTS[key];
      const b = el("button", { className: "tile" + (key === project.layout ? " on" : ""), type: "button", title: `${L.name}: ${L.plain} (${L.label})` },
        el("img", { src: layoutIcon(key, 96), alt: "" }), el("span", { textContent: L.name }));
      b.onclick = () => { closePop(); setLayout(key); };
      return b;
    })]));
  body.append(el("p", { className: "hint", textContent: "The repeat places every motif layer in the field. Patterns and borders carry their own repeat." }), grid);
}
const openLayouts = () => openPop("layouts", "Repeat", layoutPicker);
const openCarpets = () => openPop("carpets", isRect() ? "New rectangle rug" : "New round rug", (b) => carpetPicker(b, isRect()));
// The repeat as one button showing the current layout, and Density beside it.
function repeatRow(host) {
  const L = LAYOUTS[project.layout];
  const b = el("button", { className: "ghost dropbtn", type: "button", title: "Choose how motif layers repeat" },
    el("img", { src: layoutIcon(project.layout, 48), alt: "" }), el("span", { textContent: L.name }), el("span", { className: "caret", textContent: "▾" }));
  b.dataset.pop = "layouts";
  b.onclick = openLayouts;
  const { nx, ny, distortion } = layoutInfo(project.layout, project.density);
  const d = distortion > 0.001 ? ` ${(distortion * 100).toFixed(1)}% stretch to stay square.` : "";
  host.append(el("div", { className: "field" }, tipOn(el("label", { textContent: "Repeat" }),
    `${L.name}: ${L.plain}. ${nx * ny * L.ops.length} copies per tile.${d} It applies to every motif layer${project.rug?.on ? " in the rug's field" : ""}; Density sets how many fit.`), b));
  slider(host, "Density", project.density, 1, 8, 1, (v) => { project.density = v; });
}

// What you are making: a tile, a patch, a trim edge or a round rug. One at a time; the picker sits in
// the top bar and only the chosen one's settings show under Layout.
const MAKES = { tile: "Tile", patch: "Patch", trim: "Trim edge", rug: "Round rug", rect: "Rectangle rug" };
const isRect = () => !!project.rug?.on && project.rug.shape === "rect";
function makeKind() {
  if (project.rug?.on) return project.rug.shape === "rect" ? "rect" : "rug";
  if (project.patch?.on) return "patch";
  if (project.trim?.on) return "trim";
  return "tile";
}
// Round and rectangle rugs keep their own settings: the rug's size and edge, and each layer's
// place on it (ring widths, medallion size, field density, which layers show). Leaving a shape
// stores them under byShape; coming back to it puts them back. The design itself (motifs,
// colours, materials) is shared.
const RUG_SHAPE_KEYS = ["size", "edge", "edgeWidth", "edgeColour", "fringe", "mirror"];
const LAYER_SHAPE_KEYS = ["ring", "centre", "corner", "n", "scale", "rot", "x", "y", "hidden"];
const shapeOfKind = (k) => (k === "rect" ? "rect" : k === "rug" ? "round" : null);
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, clone(o[k])]));
function rememberShape(shape) {
  if (!shape || !project.rug) return;
  project.rug.byShape = { ...project.rug.byShape, [shape]: pick(project.rug, RUG_SHAPE_KEYS) };
  for (const l of project.layers) l.byShape = { ...l.byShape, [shape]: pick(l, LAYER_SHAPE_KEYS) };
}
function recallShape(shape) {
  if (!shape) return;
  const r = project.rug.byShape?.[shape];
  if (r) Object.assign(project.rug, clone(r));
  for (const l of project.layers) {
    const g = l.byShape?.[shape];
    if (!g) continue;
    // Placement keys come back only when stored; hidden is cleared when not, so a layer hidden on
    // one shape shows again on the other.
    for (const key of LAYER_SHAPE_KEYS) { if (key in g) l[key] = clone(g[key]); else if (key === "hidden") delete l[key]; }
  }
}

// A rug still at the tile's default size (30 cm, never set) gets a real rug's size, so a pile,
// shag or fur keeps its real length and the design reads under it: 190 cm across for a
// rectangle, 160 cm for a round rug. A size someone chose is left alone.
function realRugSize(proj = project) {
  if (!proj.rug?.on) return;
  proj.material = proj.material || {};
  const cm = proj.material.tileCm;
  if (cm === undefined || cm === 30) proj.material.tileCm = proj.rug.shape === "rect" ? 190 : 160;
}

function setMake(k) {
  if (k === makeKind()) return;
  mutate(() => {
    const rug = k === "rug" || k === "rect";
    rememberShape(shapeOfKind(makeKind()));
    project.rug = { ...RUG_DEFAULTS, ...project.rug, on: rug, shape: k === "rect" ? "rect" : "round" };
    recallShape(shapeOfKind(k));
    realRugSize();
    project.patch = { ...PATCH_DEFAULTS, ...project.patch, on: k === "patch" };
    project.trim = { ...TRIM_DEFAULTS, ...project.trim, on: k === "trim" };
    if (rug && !project.layers.some((l) => l.role)) starterRug();
    // A rectangle has corners: add quarter-medallions matching the medallion, if there are none.
    if (k === "rect" && !project.layers.some((l) => l.role === "corner")) {
      const med = project.layers.find((l) => l.role === "centre");
      const id = med?.id || (state.byId.has("gen_flower_medallion") ? "gen_flower_medallion" : "gen_star12");
      const at = project.layers.findIndex((l) => l.role === "ring");
      const layer = { id, ...DEFAULTS.stamp, role: "corner", corner: { ...CORNER_DEFAULTS, back: med?.centre?.back || "f2" }, set: med?.set || 0 };
      project.layers.splice(at < 0 ? project.layers.length : at, 0, layer);
      loadMotif(id).then(() => schedule());
      if (med) med.centre = { ...CENTRE_DEFAULTS, ...med.centre, stretch: med.centre?.stretch > 1 ? med.centre.stretch : 1 };
    }
  }, true);
  if (state.shape === "rug") setShape("cloth"); // the rug model now follows the Making choice
  setMode(state.mode); // shows or hides the model choice
}
function setShape(s) {
  state.shape = s;
  state.viewer?.setShape(s);
  $("shape3d").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.shape === s));
  paintView();
}
function renderMake() {
  const k = makeKind();
  $("previewRepeat").hidden = isDecal();
  $("seamsLabel").hidden = isDecal() || glMode();
  $("makeKind").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.make === k));
}
function wireMake() {
  $("makeKind").querySelectorAll("button").forEach((b) => { b.onclick = () => setMake(b.dataset.make); });
}

// The piece in one line, beside its title: what a folded section still tells you.
function pieceSummary(kind = makeKind()) {
  const cm = project.material?.tileCm ?? 30;
  if (kind === "tile") return `${fmtCm(cm)} · repeats both ways`;
  if (kind === "patch") { const pc = { ...PATCH_DEFAULTS, ...project.patch }; return `${PATCH_SHAPES[pc.shape] || pc.shape} · ${fmtCm(cm * pc.size)}` + (pc.stitchLine ? " · stitch line" : ""); }
  if (kind === "trim") { const tr = { ...TRIM_DEFAULTS, ...project.trim }; return `${TRIM_EDGES[tr.edge] || tr.edge} · ${tr.count} repeat${tr.count === 1 ? "" : "s"}` + (tr.heading ? " · heading" : ""); }
  const R = { ...RUG_DEFAULTS, ...project.rug }, w = R.size * cm, edge = (RUG_EDGES[R.edge] || R.edge || "").toLowerCase();
  if (kind === "rect") return `${RUG_RATIOS[R.ratio] || R.ratio} · ${fmtCm(w).replace(" cm", "")} × ${fmtCm(w * R.ratio)} · ${edge}`;
  return R.braid ? `${fmtCm(w)} across · braided` : `${fmtCm(w)} across · ${edge}`;
}
function renderTrim() {
  const host = $("trimControls");
  host.replaceChildren();
  const kind = makeKind(), rug = kind === "rug" || kind === "rect";
  $("makeTitle").textContent = MAKES[kind];
  secNote("secMake", pieceSummary(kind));
  secTip("secMake", "");
  $("startRow").hidden = !rug;
  if (kind === "tile") {
    host.append(el("p", { className: "hint", textContent: "A tile repeats both ways and has no shape of its own. Its size is on the job card; how motifs repeat is on a motif layer's Place tab." }));
    return;
  }
  if (rug) { renderRug(host); return; }
  const pc = { ...PATCH_DEFAULTS, ...project.patch };
  if (kind === "patch") {
    const seg = el("div", { className: "seg" });
    for (const [k, label] of Object.entries(PATCH_SHAPES)) {
      const b = el("button", { className: "iconseg" + (k === pc.shape ? " on" : ""), title: label },
        el("img", { src: patchIcon(k, 48), alt: "" }), el("span", { textContent: label }));
      b.onclick = () => mutate(() => { project.patch = { ...PATCH_DEFAULTS, ...project.patch, shape: k }; }, true);
      seg.append(b);
    }
    host.append(seg);
    const setP = (key) => (v) => { project.patch = { ...PATCH_DEFAULTS, ...project.patch, [key]: v }; };
    slider(host, "Size", pc.size, 0.4, 0.98, 0.01, setP("size"), (v) => Math.round(v * 100) + "%");
    slider(host, "Border", pc.border, 0, 1, 0.01, setP("border"), (v) => Math.round(v * 100) + "%");
    const t = el("div", { className: "toggles" });
    toggle(t, "Stitch line inside the border", pc.stitchLine, (v) => { project.patch = { ...PATCH_DEFAULTS, ...project.patch, stitchLine: v }; });
    host.append(t);
    secTip("secMake", "A badge with a sewn border. The border uses the Ink colour and stitch: set Ink to Satin for a merrowed edge.");
    return;
  }
  const tr = { ...TRIM_DEFAULTS, ...project.trim };
  const seg = el("div", { className: "seg" });
  for (const [k, label] of Object.entries(TRIM_EDGES)) {
    const b = el("button", { className: "iconseg" + (k === tr.edge ? " on" : ""), title: label },
      el("img", { src: edgeIcon(k, 40), alt: "" }), el("span", { textContent: label }));
    b.onclick = () => mutate(() => { project.trim = { ...TRIM_DEFAULTS, ...project.trim, edge: k }; }, true);
    seg.append(b);
  }
  host.append(seg);
  const set = (key) => (v) => { project.trim = { ...TRIM_DEFAULTS, ...project.trim, [key]: v }; };
  const pct = (v) => Math.round(v * 100) + "%";
  slider(host, "Repeats", tr.count, 1, 8, 1, set("count"));
  if (tr.edge !== "straight") slider(host, "Edge depth", tr.depth, 0.04, 0.4, 0.01, set("depth"), pct);
  slider(host, "Bottom", tr.bottom, 0.4, 0.97, 0.01, set("bottom"), pct);
  if (tr.heading) slider(host, "Heading", tr.band, 0.03, 0.22, 0.005, set("band"), pct);
  const t = el("div", { className: "toggles" });
  toggle(t, "Heading band", tr.heading, (v) => { project.trim = { ...TRIM_DEFAULTS, ...project.trim, heading: v }; });
  toggle(t, "Picots", tr.picots, (v) => { project.trim = { ...TRIM_DEFAULTS, ...project.trim, picots: v }; });
  host.append(t);
}

// Round rug: a decal designed in the round. Layers take roles (Field, Centre, Ring) in the layer
// controls; this panel sets the rug itself.
function renderRug(host) {
  const rg = { ...RUG_DEFAULTS, ...project.rug };
  if (!rg.on) return false;
  const set = (key) => (v) => { project.rug = { ...RUG_DEFAULTS, ...project.rug, [key]: v }; };
  const pct = (v) => Math.round(v * 100) + "%";
  const rect = rg.shape === "rect";
  host.append(subhead("Shape"));
  if (rect) {
    const seg = el("div", { className: "seg" });
    for (const [k, label] of Object.entries(RUG_RATIOS)) {
      const b = el("button", { textContent: label, className: Math.abs(+k - rg.ratio) < 0.01 ? "on" : "" });
      b.onclick = () => mutate(() => { project.rug = { ...RUG_DEFAULTS, ...project.rug, ratio: +k }; }, true);
      seg.append(b);
    }
    host.append(el("div", { className: "field" }, el("label", { textContent: "Proportions" }), seg));
  }
  slider(host, "Rug size", rg.size, 0.6, 1, 0.01, set("size"), pct);
  hintTip(host, "How much of the square texture the rug fills; the rest is transparent. Its size in cm is on the job card.");
  const t0 = el("div", { className: "toggles" });
  if (!rect) toggle(t0, "Braided (one braid coiled from the middle)", rg.braid, (v) => { project.rug = { ...RUG_DEFAULTS, ...project.rug, braid: v }; });
  if (rect || !rg.braid) toggle(t0, "Mirror the field round the centre", rg.mirror, (v) => { project.rug = { ...RUG_DEFAULTS, ...project.rug, mirror: v }; });
  host.append(t0);
  if (rg.braid && !rect) {
    slider(host, "Coils", rg.coils, 4, 40, 1, set("coils"));
    slider(host, "Coils per colour", rg.band, 1, 8, 1, set("band"));
    slider(host, "Colour order", rg.seed, 1, 99, 1, set("seed"));
  }
  // Its edge.
  host.append(subhead("Edge"));
  const seg = el("div", { className: "seg" });
  for (const [k, label] of Object.entries(RUG_EDGES)) {
    const b = el("button", { textContent: label, className: k === rg.edge ? "on" : "" });
    b.onclick = () => mutate(() => { project.rug = { ...RUG_DEFAULTS, ...project.rug, edge: k }; }, true);
    seg.append(b);
  }
  host.append(seg);
  if (rg.edge !== "none") {
    slider(host, "Edge width", rg.edgeWidth, 0.05, 1.5, 0.05, set("edgeWidth"), pct);
    host.append(colourSelect("rugEdgeColour", "Edge colour", rg.edgeColour, (v) => { project.rug = { ...RUG_DEFAULTS, ...project.rug, edgeColour: v }; }, false));
  }
  if (rg.edge === "fringe") slider(host, "Fringe length", rect ? rg.fringe : Math.min(rg.fringe, 0.25), 0.03, rect ? 0.4 : 0.25, 0.01, set("fringe"), pct);
  secTip("secMake", rect
    ? "The rug itself: its proportions, size and edge. Each layer is the Field, the Medallion, the Corners or a Border (layer > Place > On the rug); Add border sits on the Layers heading. Borders repeat a whole number of times along each side and turn the corners on a mitre or round a corner block. Fringe runs along the short ends. Made by hand is under Material."
    : rg.braid
    ? "A braided rug ignores the layers: its colours are Ground, Fill A and Fill B, with Ink in the creases."
    : "The rug itself: its size and edge. Each layer is a Field, a Centre or a Ring (layer > Place > On the rug); Add ring sits on the Layers heading. Rings repeat a whole number of times round, so they always close. Round and rectangle rugs keep their own sizes, borders and edges. Made by hand is under Material.");
  return true;
}
// A small heading inside a panel section.
const subhead = (text) => el("h3", { className: "subhead", textContent: text });

// The floor a rug lies on in 3D: its own menu on the view, so it is found where it shows. Older
// projects kept it under Made by hand (real.floor), which still counts until a floor is picked here.
// Only the 3D view changes, so nothing is baked again.
// Knots across and down the whole picture, for the 3D view's tufts; null when the rug is not cut
// pile (a flat-weave, a braid, fur), which has none.
function tuftsOf(info) {
  if (materialOf(project).ground?.type !== "pile" || project.rug?.braid) return null;
  const g = rugGeom(RN, RN, { ...RUG_DEFAULTS, ...project.rug }), u = (v) => v / RN;
  const k = info ? knotGrid(1, info.geom, info.kpsi, info.tileCm)
    : knotGrid(1, { cx: 0.5, cy: 0.5, bx: u(g.bx), by: u(g.by) }, project.rug?.kpsi ?? 100, project.material?.tileCm ?? 30);
  return [1 / k.cw, 1 / k.ch];
}
// The rug's longest side in cm, for the floor's scale.
function rugLongCm() {
  const R = { ...RUG_DEFAULTS, ...project.rug }, G = rugGeom(RN, RN, R), cm = project.material?.tileCm ?? 190;
  return Math.max(2 * G.bx, 2 * G.by) / RN * cm;
}
const floorOn = () => !!project.rug?.on && (project.floorOn ?? !!realOf(project.rug).floor);
function renderFloorMenu() {
  const on = floorOn(), cur = floorOf(project.floorKind || "oak")[0];
  $("floorName").textContent = "Floor: " + (on ? floorOf(cur)[1] : "None");
  const pick = (k) => {
    project.floorOn = !!k; if (k) project.floorKind = k;
    $("floorMenu").open = false; persist(); renderFloorMenu(); paintView();
  };
  const tile = (k, t, sw) => {
    const b = el("button", { type: "button", className: (k ? on && k === cur : !on) ? "on" : "", title: t }, sw, el("span", { textContent: t }));
    b.onclick = () => pick(k);
    return b;
  };
  // Each floor's swatch is a small crop of its own scan.
  const sw = (k) => { const i = el("i"); i.style.background = `url("floors/${k}_s.jpg") center / cover`; return i; };
  const group = (g) => FLOORS.filter((f) => f[3] === g).map(([k, t]) => tile(k, t, sw(k)));
  // Tile size: how big the planks, tiles and slabs are drawn against the rug (100% is the
  // floor's own size). Moves live; saved when let go.
  const sc = project.floorScale || 1, val = el("b", { textContent: Math.round(sc * 100) + "%" });
  const rng = el("input", { type: "range", min: 40, max: 250, step: 5, value: Math.round(sc * 100), disabled: !on,
    title: "How big the planks and tiles are against the rug. Double-click for 100%" });
  rng.oninput = () => { project.floorScale = +rng.value / 100; val.textContent = rng.value + "%"; paintView(); };
  rng.onchange = () => persist();
  rng.ondblclick = () => { rng.value = 100; rng.oninput(); persist(); };
  $("floorList").replaceChildren(
    el("label", { className: "floorsize" }, el("span", { textContent: "Tile size" }), rng, val),
    el("div", { className: "floorpick" }, tile(null, "None", el("i", { className: "fl-none" })), ...group("floor")),
    el("p", { className: "sub floorhead", textContent: "Wood" }),
    el("div", { className: "floorpick" }, ...group("wood")),
    el("p", { className: "sub floorhead", textContent: "Marble, onyx and travertine" }),
    el("div", { className: "floorpick" }, ...group("marble")),
    el("p", { className: "sub floorhead", textContent: "Photo scans: Poly Haven and ambientCG (CC0)" }));
}

// Made by hand: everything that makes the rug read as woven, each one on its own so you can see
// what it does (see rugreal.js). Off shows the clean design. It is how the rug is made rather
// than what it shows, so it sits on the Material tab, for rugs only (not braided ones).
function renderReal() {
  const sec = $("secReal"), host = $("realControls");
  const show = !!project.rug?.on && !braided();
  sec.classList.toggle("none", !show);
  host.replaceChildren();
  if (!show) return;
  const rect = isRect(), rl = realOf(project.rug);
  secNote("secReal", rl.on ? "on" : "off");
  secTip("secReal", "What makes a rug read as woven rather than printed: the design on the knot grid, dye lots, the hand-made shape, wear, the lean of the pile and how it lies on the floor. Each shows in Flat, Lit and 3D (ripples and curled corners in 3D; the floor is under Floor at the bottom right of the 3D view), and goes into exports.");
  const setR = (k) => (v) => { project.rug = { ...RUG_DEFAULTS, ...project.rug, real: { ...realOf(project.rug), [k]: v } }; };
  const pct = (v) => Math.round(v * 100) + "%";
  const t = el("div", { className: "toggles" });
  toggle(t, "Made like a real rug", rl.on, setR("on"));
  host.append(t);
  if (!rl.on) return;
  const t1 = el("div", { className: "toggles" });
  toggle(t1, "Knot grid (the job card's knots per in²)", rl.knots, setR("knots"));
  host.append(t1);
  hintTip(host, "Each knot is one colour, so curves step: coarse at 30–60 knots per square inch (village rugs), smooth at 300 and up (fine silk). Change the knots on the job card.");
  if (rl.knots) slider(host, "Colour bleed", rl.bleed, 0, 1, 0.05, setR("bleed"), pct);
  slider(host, "Abrash (dye lots)", rl.abrash, 0, 1, 0.05, setR("abrash"), pct);
  hintTip(host, "Wool dyed in small batches: each colour shifts a shade in bands along the rug. Strong on village rugs and Gabbehs, faint on city rugs.");
  slider(host, "Knot shading", rl.jitter, 0, 1, 0.05, setR("jitter"), pct);
  slider(host, "Hand-made shape", rl.handmade, 0, 1, 0.05, setR("handmade"), pct);
  hintTip(host, "Sides not quite straight, one end a touch wider, borders that wander, a knotted fringe of uneven length and wrapped side cords.");
  slider(host, "Age", rl.age, 0, 1, 0.05, setR("age"), pct);
  hintTip(host, "Colours faded at the tips, and the pile worn down where people walk until the cotton foundation shows. Dark browns and blacks wear lowest (old iron dyes eat the wool): set how much under Dark dyes worn low.");
  if (rl.age > 0) slider(host, "Dark dyes worn low", rl.corrode, 0, 1, 0.05, setR("corrode"), pct);
  slider(host, "Pile direction", rl.pile, 0, 1, 0.05, setR("pile"), pct);
  hintTip(host, "The pile leans towards one end: seen from that end the rug is lighter, from the other deeper and richer, and the sheen runs along it. Turn it in Lit or 3D, or move the light.");
  slider(host, "Ripples (3D)", rl.wave, 0, 1, 0.05, setR("wave"), pct);
  if (rect) slider(host, "Curled corners (3D)", rl.curl, 0, 1, 0.05, setR("curl"), pct);
  const hand = el("button", { className: "ghost small", type: "button", textContent: "Another weaver", title: "The same settings, woven by another hand: new dye lots, shape and wear" });
  hand.onclick = () => mutate(() => setR("seed")((rl.seed % 97) + 13), true);
  host.append(el("div", { className: "btnrow" }, hand));
}

// Band motifs for new rings, and a starter rug: the current layers stay as the field, with a
// medallion in the middle and a main border between two guard stripes.
const RUG_BANDS = ["p0095_008", "p0087_029", "p0061_022", "p0094_021", "p0051_006"];
// A new ring (or border) just inside the innermost one, made the layer being edited.
function addRugRing(id, defaults) {
  const rings = project.layers.filter((l) => l.role === "ring");
  const inner = rings.length ? Math.min(...rings.map((l) => ({ ...RING_DEFAULTS, ...l.ring }).inner)) : 0.9;
  const outer = Math.max(0.1, inner), w = Math.min(0.12, outer);
  project.layers.push({ id, ...defaults, role: "ring", ring: { ...RING_DEFAULTS, outer, inner: Math.max(0, outer - w) } });
  state.activeLayer = project.layers.length - 1;
}
// On a rug, a rug piece from the library goes to its own place, whatever layer is selected: a
// medallion to the Centre (Medallion) layer, a corner piece to the Corners, a border strip to a
// Ring (Border). If the selected layer already has that place, the piece just replaces its motif.
// Without such a layer one is added, and selected, so the next piece of the kind swaps into it.
// Returns true when it has placed the piece itself.
function placeRugPiece(id, m, role) {
  if (role === "corner" && !isRect()) role = "centre";
  if (role === "whole") { placeWholePlate(id, m); return true; }
  // A layer hidden under a whole plate comes back into view when a piece is put in it.
  if (project.layers[state.activeLayer]?.role === role) { project.layers[state.activeLayer].hidden = false; return false; }
  const at = project.layers.findIndex((l) => l.role === role);
  if (at >= 0) { state.activeLayer = at; project.layers[at].hidden = false; return false; }
  mutate(() => {
    if (role === "ring") { addRugRing(id, DEFAULTS[m.kind]); return; }
    const set = project.layers[state.activeLayer]?.set || 0;
    const layer = role === "centre"
      ? { id, ...DEFAULTS.stamp, role, centre: { ...CENTRE_DEFAULTS, size: 0.36 }, set }
      : { id, ...DEFAULTS.stamp, role, corner: { ...CORNER_DEFAULTS }, set };
    const ring = project.layers.findIndex((l) => l.role === "ring");
    const i = ring < 0 ? project.layers.length : ring;
    project.layers.splice(i, 0, layer);
    state.activeLayer = i;
  }, true);
  return true;
}
// A whole plate is the rug: it takes the place of the field, and the rings, medallion and
// corners are hidden (not removed, so the eye brings any of them back). A rectangle takes the
// plate's proportions.
function placeWholePlate(id, m) {
  mutate(() => {
    let i = project.layers.findIndex((l) => l.role === "whole");
    if (i < 0) i = project.layers.findIndex((l) => (l.role || "field") === "field");
    if (i < 0) { project.layers.unshift({ id, ...DEFAULTS.stamp }); i = 0; }
    const l = project.layers[i];
    l.id = id; l.role = "whole"; l.hidden = false;
    for (const o of project.layers) if (o !== l) o.hidden = true;
    if (isRect()) project.rug.ratio = +(Math.min(m.w, m.h) / Math.max(m.w, m.h)).toFixed(3);
    state.activeLayer = i;
  }, true);
}
// Seasonal starters: a whole design to begin from (what is being made, its layers and colours).
// Rings and borders are listed outermost first.
const starterRing = (id, outer, inner, extra = {}) => ({ id, role: "ring", ring: { ...RING_DEFAULTS, outer, inner, count: 0, back: "ground", ...extra } });
const STARTERS = [
  { label: "Christmas round rug", make: "rug", palette: "Christmas Classic", layers: [
    { id: "cell_us_snowfall", role: "field", n: 4 }, { id: "gen_us_poinsettia", role: "centre", centre: { size: 0.34, back: "ground" } },
    starterRing("band_us_holly_garland", 1, 0.84, { back: "ground" }), starterRing("band_us_candy_cane_border", 0.84, 0.74, { back: "ground" })] },
  { label: "Christmas sweater knit", make: "tile", palette: "Nordic Christmas", material: "knit", layers: [
    { id: "cell_us_knit_stars", n: 2 }] },
  { label: "Hanukkah table runner", make: "rect", ratio: 0.333, palette: "Hanukkah", layers: [
    { id: "cell_us_stars_of_david", role: "field", n: 4 }, { id: "gen_us_menorah", role: "centre", centre: { size: 0.7, back: "ground" } },
    starterRing("band_us_candle_border", 1, 0.8)] },
  { label: "Thanksgiving table runner", make: "rect", ratio: 0.333, palette: "Harvest Table", layers: [
    { id: "cell_us_falling_leaves", role: "field", n: 3 }, { id: "gen_us_cornucopia", role: "centre", centre: { size: 0.72, back: "ground" } },
    starterRing("band_us_leaf_garland", 1, 0.8), starterRing("band_us_wheat_border", 0.8, 0.7, { back: "f2" })] },
  { label: "Halloween trim", make: "trim", palette: "Halloween Night", layers: [{ id: "band_us_pumpkin_vine", n: 2, rows: 1, y: 0.42 }] },
  { label: "Halloween tile", make: "tile", palette: "Pumpkin Patch", layers: [{ id: "cell_us_halloween_toss", n: 2 }] },
  { label: "Fourth of July bunting trim", make: "trim", palette: "Old Glory", layers: [{ id: "band_us_bunting_swags", n: 1, rows: 1, y: 0.3 }] },
  { label: "Stars and stripes quilt", make: "tile", palette: "Faded Americana", layers: [{ id: "cell_us_sawtooth_star", n: 1 }] },
  { label: "Valentine tile", make: "tile", palette: "Valentine", layers: [{ id: "cell_us_hearts", n: 2 }] },
  { label: "Easter tile", make: "tile", palette: "Easter Pastels", layers: [{ id: "cell_us_eggs", n: 2 }] },
  { label: "St Patrick's tile", make: "tile", palette: "Shamrock", layers: [{ id: "cell_us_shamrocks", n: 2 }] },
  { label: "Day of the Dead patch", make: "patch", palette: "Dia de Muertos", layout: "grid", density: 1, layers: [{ id: "gen_us_calavera", scale: 0.56 }] },
  { label: "Pennsylvania Dutch hex rug", make: "rug", palette: "Pennsylvania Dutch", layers: [
    { id: "cell_us_fraktur", role: "field", n: 3 }, { id: "gen_us_hex_sign", role: "centre", centre: { size: 0.5, back: "ground" } },
    starterRing("band_us_tulip_birds", 1, 0.8)] },
  { label: "Log Cabin quilt", make: "tile", palette: "Quilt Calico", layers: [{ id: "cell_us_log_cabin", n: 1 }] },
  { label: "Hawaiian quilt patch", make: "patch", palette: "Aloha", layout: "grid", density: 1, layers: [{ id: "gen_us_hawaiian_quilt", scale: 0.6 }] },
  { label: "Nautical rectangle rug", make: "rect", palette: "New England Nautical", layers: [
    { id: "cell_us_breton_stripe", role: "field", n: 2 }, { id: "gen_us_ship_wheel", role: "centre", centre: { size: 0.5, back: "ground" } },
    starterRing("band_us_rope", 1, 0.93), starterRing("band_us_signal_flags", 0.93, 0.78)] },
];
// A starter laid out as a project of its own, leaving the one on the loom alone.
function starterProject(st) {
  const p = clone(project);
  p.material = presetMaterial("rug"); delete p.colourGrads; delete p.rug;
  withProject(p, () => layStarter(st));
  return p;
}
function layStarter(st, pal = PALETTES.find((p) => p[0] === st.palette)) {
  const kindOf = (id) => state.byId.get(id)?.kind || (id.startsWith("cell_") ? "cell" : id.startsWith("band_") ? "band" : "stamp");
  {
    const rug = st.make === "rug" || st.make === "rect";
    project.rug = { ...RUG_DEFAULTS, ...project.rug, on: rug, shape: st.make === "rect" ? "rect" : "round", braid: false, ...(st.ratio ? { ratio: st.ratio } : {}), ...(st.rug || {}) };
    if (st.rugByShape) project.rug.byShape = clone(st.rugByShape); else delete project.rug.byShape;
    realRugSize();
    project.patch = { ...PATCH_DEFAULTS, ...project.patch, on: st.make === "patch" };
    project.trim = { ...TRIM_DEFAULTS, ...project.trim, on: st.make === "trim" };
    project.layers = st.layers.map((l) => {
      const { role, ...rest } = l;
      const layer = { ...DEFAULTS[kindOf(l.id)], ...rest, set: l.set || 0 };
      if (!layer.set) delete layer.set;
      if (rug) layer.role = role || "field";
      if (layer.centre) layer.centre = { ...CENTRE_DEFAULTS, ...layer.centre };
      return layer;
    });
    if (pal) project.palette = withExtras(pal.slice(1));
    if (st.colours) project.palette = withExtras(st.colours);
    ensureSets();
    if (st.material) project.material = applyPreset(project.material || presetMaterial("flat"), st.material);
    if (st.layout) { project.layout = st.layout; project.density = st.density ?? project.density; }
    project.name = st.label.replace(/[^A-Za-z0-9]+/g, "_");
  }
}
function startFrom(st) {
  const pal = PALETTES.find((p) => p[0] === st.palette);
  mutate(() => layStarter(st, pal), true);
  if (pal) state.paletteName = st.palette;
  if (st.colours) state.paletteName = st.label;
  state.activeLayer = 0;
  Promise.all(project.layers.map((l) => loadMotif(l.id))).then(() => { renderPanels(); schedule(); });
  if (state.shape === "rug") setShape("cloth");
  setMode(state.mode);
}
// Carpet styles: a whole carpet from one tradition, in its own colours, laid out the way such
// carpets are (field, medallion, corners, then the borders from the outside in). Colours: the
// ground, then Ink, Fill A and Fill B for each set; the field uses set 1, the medallion and
// corners set 2, the borders set 3.
const rugRing = (id, outer, inner, back = "ground") => ({ id, role: "ring", set: 2, ring: { ...RING_DEFAULTS, outer, inner, count: 0, back } });
const CARPETS = [
  { label: "Tabriz Herati", group: "Persian", about: "Tabriz, north-west Persia: the Herati (fish) field round a lobed medallion with pendants, quarter medallions in the corners, and a palmette-and-rosette main border between trefoil guards.",
    colours: ["#7d1a1d", "#1b1626", "#e9dcbf", "#22325e", "#1b1626", "#efe3c6", "#22325e", "#1b1626", "#e7d6ae", "#22325e"],
    field: { id: "cell_rug_herati", n: 4 }, centre: { id: "gen_rug_toranj", size: 0.62, stretch: 1.25, back: "none" }, corner: { id: "gen_rug_toranj", size: 0.6, back: "none" },
    rings: [["band_rug_reciprocal", 1, 0.95, "f2"], ["band_rug_herati_border", 0.95, 0.8, "ground"], ["band_rug_pearl_guard", 0.8, 0.76, "f2"]] },
  { label: "Isfahan Shah Abbasi", group: "Persian", about: "Isfahan and Kashan: palmettes and rosettes on a crossing arabesque vine, a starry medallion and a deep Herati border.",
    colours: ["#efe3c6", "#2a1d1a", "#a3262b", "#24395f", "#2a1d1a", "#e3c47c", "#a3262b", "#2a1d1a", "#e3c47c", "#24395f"],
    field: { id: "cell_rug_shah_abbasi", n: 3 }, centre: { id: "gen_rug_toranj", size: 0.58, stretch: 1.2, back: "none" }, corner: { id: "gen_rug_toranj", size: 0.6, back: "none" },
    rings: [["band_rug_pearl_guard", 1, 0.96, "f2"], ["band_rug_herati_border", 0.96, 0.8, "f2"], ["band_rug_reciprocal", 0.8, 0.75, "ground"]] },
  { label: "Varamin Mina Khani", group: "Persian", about: "Varamin, near Tehran: an all-over net of big and small flowers on a dark blue field, with no medallion.",
    colours: ["#1d2747", "#121018", "#e8d7ad", "#a8302f", "#121018", "#e8d7ad", "#a8302f", "#121018", "#e8d7ad", "#8b1f22"],
    field: { id: "cell_rug_mina_khani", n: 4 },
    rings: [["band_rug_reciprocal", 1, 0.95, "f2"], ["band_rug_herati_border", 0.95, 0.8, "f2"], ["band_rug_pearl_guard", 0.8, 0.76, "ground"]] },
  { label: "Bakhtiari Garden", group: "Persian", about: "Bakhtiari, western Persia: the garden carpet (khesti), compartments holding cypresses, flowering trees and vases.",
    colours: ["#e6d6b0", "#231a14", "#3f6b45", "#9c2f25", "#231a14", "#e6d6b0", "#9c2f25", "#231a14", "#d8b36a", "#3f6b45"],
    field: { id: "cell_rug_garden", n: 2 },
    rings: [["band_rug_pearl_guard", 1, 0.96, "f2"], ["band_rug_herati_border", 0.96, 0.82, "ground"]] },
  { label: "Kashmir Chinar Silk", group: "Kashmiri", about: "Srinagar silk: chinar leaves on a vine trellis round a flower medallion in a leaf wreath, with a paisley border.",
    colours: ["#f0e6cf", "#2b2420", "#8c2a3c", "#2f5a4a", "#2b2420", "#f0e6cf", "#8c2a3c", "#2b2420", "#d9b46a", "#2f5a4a"],
    field: { id: "cell_rug_chinar", n: 5 }, centre: { id: "gen_rug_kashmir_medallion", size: 0.5, back: "ground" }, corner: { id: "gen_rug_kashmir_medallion", back: "ground" },
    rings: [["band_rug_pearl_guard", 1, 0.96, "f2"], ["band_rug_boteh_border", 0.96, 0.8, "ground"], ["band_rug_pearl_guard", 0.8, 0.76, "f2"]] },
  { label: "Kashmir Paisley", group: "Kashmiri", about: "The Kashmir boteh (paisley) in rows facing both ways, as on the shawls and carpets of the valley.",
    colours: ["#7a1c2b", "#1d1418", "#e9d6a9", "#26475a", "#1d1418", "#e9d6a9", "#26475a", "#1d1418", "#e9d6a9", "#c48a3a"],
    field: { id: "cell_rug_kashmir_boteh", n: 3 },
    rings: [["band_rug_reciprocal", 1, 0.95, "f2"], ["band_rug_boteh_border", 0.95, 0.8, "ground"], ["band_rug_pearl_guard", 0.8, 0.76, "f2"]] },
  { label: "Tree of Life", group: "Kashmiri", about: "A flowering tree rising from a vase over a field of small flowering plants (millefleur), a Kashmiri and Mughal favourite.",
    colours: ["#ede1c4", "#2a211b", "#9e2d2c", "#2e4f66", "#2a211b", "#9e2d2c", "#3d6b4a", "#2a211b", "#d6ac5c", "#9e2d2c"],
    field: { id: "cell_rug_millefleur", n: 3 }, centre: { id: "gen_rug_tree_of_life", size: 0.8, stretch: 1.45, back: "none" },
    rings: [["band_rug_pearl_guard", 1, 0.96, "f2"], ["band_rug_boteh_border", 0.96, 0.82, "ground"]] },
  { label: "Dhurrie", group: "Indian", about: "The Indian dhurrie, a cotton flat-weave: broad stripes in indigo, madder and white, some carrying rows of small diamonds or arrows.",
    colours: ["#efe6d2", "#1e2238", "#2d4f8a", "#b23a2e", "#1e2238", "#2d4f8a", "#e1a43a", "#1e2238", "#2d4f8a", "#b23a2e"],
    field: { id: "cell_rug_dhurrie", n: 3 }, material: "flatweave", rect: { mirror: false }, roundRug: { mirror: false },
    rings: [["band_rug_kilim_band", 1, 0.92, "ground"]] },
  { label: "Heriz", group: "Village & Tribal", about: "Heriz, north-west Persia: a bold angular medallion with anchor arms and hooked edges, on a field of stars.",
    colours: ["#a8392b", "#1e1a22", "#e8dcc0", "#27466b", "#1e1a22", "#e8dcc0", "#27466b", "#1e1a22", "#e8dcc0", "#a8392b"],
    field: { id: "cell_rug_caucasian_stars", n: 4 }, centre: { id: "gen_rug_heriz", size: 0.6, back: "none" }, corner: { id: "gen_rug_heriz", size: 0.5, back: "none" },
    rings: [["band_rug_running_dog", 1, 0.93, "ground"], ["band_rug_kufic", 0.93, 0.8, "f2"]] },
  { label: "Turkmen Bokhara", group: "Village & Tribal", about: "Turkmen (Tekke): rows of quartered octagon guls joined by lines, with minor guls between, on madder red.",
    colours: ["#8a1f22", "#14101a", "#e7d9bd", "#1c2440", "#14101a", "#e7d9bd", "#1c2440", "#14101a", "#e7d9bd", "#8a1f22"],
    field: { id: "cell_rug_turkmen_gul", n: 3 },
    rings: [["band_rug_kufic", 1, 0.88, "ground"], ["band_rug_running_dog", 0.88, 0.82, "ground"]] },
  { label: "Kazak Stars", group: "Village & Tribal", about: "Kazak, the Caucasus: large hooked stars with latch hooks and a running-dog border, in strong primaries.",
    colours: ["#a52b25", "#191512", "#ead9b0", "#2a4f78", "#191512", "#ead9b0", "#2a4f78", "#191512", "#e0b84a", "#3b6b3f"],
    field: { id: "cell_rug_caucasian_stars", n: 2 },
    rings: [["band_rug_reciprocal", 1, 0.95, "f2"], ["band_rug_running_dog", 0.95, 0.83, "ground"]] },
  { label: "Qashqai", group: "Village & Tribal", about: "Qashqai nomads of Fars: lozenge medallions stacked on a pole, hooked along their sides, on a field crowded with small stars, botehs, combs and birds.",
    colours: ["#9b2b26", "#1a1416", "#ead8b2", "#24406a", "#1a1416", "#ead8b2", "#24406a", "#1a1416", "#e6b54d", "#24406a"],
    field: { id: "cell_rug_qashqai_field", n: 2 }, centre: { id: "gen_rug_qashqai", size: 0.62, stretch: 1.7, back: "none" },
    round: { centre: 0.5 },
    rings: [["band_rug_reciprocal", 1, 0.95, "f2"], ["band_rug_berber", 0.95, 0.83, "ground"]] },
  { label: "Gabbeh", group: "Village & Tribal", about: "Gabbeh, the thick pile rug of the Zagros: an open field of softly streaked wool (abrash) with a few small trees, bound simply.",
    colours: ["#b04a2c", "#2a1a14", "#e2c27a", "#a2412a", "#2a1a14", "#e2c27a", "#3c5a3c", "#2a1a14", "#e2c27a", "#7a2e1e"],
    field: { id: "cell_rug_gabbeh", n: 1 },
    rings: [["band_rug_kilim_band", 1, 0.93, "ground"]] },
  { label: "Peking", group: "Chinese & Tibetan", about: "Peking and Ningxia: a shou (long life) roundel in a ring of cloud heads, auspicious clouds over the field, a key-fret border and waves.",
    colours: ["#25406e", "#14182a", "#ead9b4", "#d39a4a", "#14182a", "#ead9b4", "#d39a4a", "#14182a", "#ead9b4", "#25406e"],
    field: { id: "cell_rug_clouds", n: 3 }, centre: { id: "gen_rug_shou", size: 0.5, back: "none" }, corner: { id: "gen_rug_shou", size: 0.42, back: "none" },
    rings: [["band_rug_key_fret", 1, 0.93, "ground"], ["band_rug_waves", 0.93, 0.8, "ground"]] },
  { label: "Tibetan Tiger", group: "Chinese & Tibetan", about: "The Tibetan tiger rug: the coat as the whole field, tapered broken stripes on saffron, a narrow fret border.",
    colours: ["#cc7a2b", "#1a120c", "#f1dcb0", "#8f4d1e", "#1a120c", "#f1dcb0", "#8f4d1e", "#1a120c", "#f1dcb0", "#8f4d1e"],
    field: { id: "cell_rug_tiger", n: 1 },
    rings: [["band_rug_key_fret", 1, 0.95, "f2"]] },
  { label: "Tibetan Dorje", group: "Chinese & Tibetan", about: "A Tibetan meditation rug: the double vajra (dorje) on a field of clouds, waves along the border.",
    colours: ["#7d2023", "#16110f", "#e8c66c", "#24406a", "#16110f", "#e8c66c", "#24406a", "#16110f", "#e8c66c", "#24406a"],
    field: { id: "cell_rug_clouds", n: 4 }, centre: { id: "gen_rug_dorje", size: 0.85, back: "none" }, round: { centre: 0.75 },
    rings: [["band_rug_waves", 1, 0.84, "ground"]] },
  { label: "Beni Ourain", group: "Moroccan & Anatolian", about: "Beni Ourain, Middle Atlas: undyed ivory wool in a deep shag, crossed by thin dark lines in an uneven lozenge lattice.",
    colours: ["#efe7d6", "#2b2622", "#d9cdb5", "#c9bda5", "#2b2622", "#d9cdb5", "#c9bda5", "#2b2622", "#d9cdb5", "#c9bda5"],
    field: { id: "cell_rug_beni_ourain", n: 2 }, material: "shag",
    rings: [] },
  { label: "Star Ushak", group: "Moroccan & Anatolian", about: "Ushak, western Anatolia (16th century): large eight-lobed star medallions on red with a yellow arabesque, a Kufic border.",
    colours: ["#a3262b", "#1a1418", "#e3b84a", "#1f3765", "#1a1418", "#e3b84a", "#1f3765", "#1a1418", "#e3b84a", "#1f3765"],
    field: { id: "cell_rug_lotto", n: 3 }, centre: { id: "gen_rug_ushak_star", size: 0.6, stretch: 1.15, back: "none" }, corner: { id: "gen_rug_ushak_star", size: 0.5, back: "none" },
    rings: [["band_rug_reciprocal", 1, 0.95, "f2"], ["band_rug_kufic", 0.95, 0.82, "ground"]] },
  { label: "Lotto", group: "Moroccan & Anatolian", about: "The Lotto carpet of Ushak: an angular yellow arabesque lattice on red, named after the painter Lorenzo Lotto, who showed one.",
    colours: ["#a52a24", "#1a1416", "#e5bb48", "#24406a", "#1a1416", "#e5bb48", "#24406a", "#1a1416", "#e5bb48", "#24406a"],
    field: { id: "cell_rug_lotto", n: 3 },
    rings: [["band_rug_kufic", 1, 0.86, "f2"], ["band_rug_pearl_guard", 0.86, 0.82, "ground"]] },
  { label: "Anatolian Kilim", group: "Moroccan & Anatolian", about: "An Anatolian kilim, flat-woven: rows of stepped, hooked diamonds between bands of small triangles, a zigzag border.",
    colours: ["#b2332a", "#1d1816", "#e9d8b0", "#2c4a78", "#1d1816", "#e9d8b0", "#2c4a78", "#1d1816", "#e3b34c", "#2c4a78"],
    field: { id: "cell_rug_kilim", n: 1 }, material: "flatweave",
    rings: [["band_rug_kilim_band", 1, 0.9, "ground"]] },
  { label: "Aubusson", group: "European", about: "Aubusson, France: a flat-woven tapestry carpet in soft colours, a rococo cartouche of C-scrolls round a bouquet, scattered sprays and a rose-and-ribbon border.",
    colours: ["#efe3cf", "#5a4434", "#c97a7d", "#7f9b7c", "#5a4434", "#c97a7d", "#7f9b7c", "#5a4434", "#d9a3a0", "#7f9b7c"],
    field: { id: "cell_rug_flower_sprays", n: 2 }, centre: { id: "gen_rug_aubusson", size: 0.62, stretch: 1.2, back: "none" }, corner: { id: "gen_rug_aubusson", size: 0.45, back: "none" },
    material: "flatweave",
    rings: [["band_rug_pearl_guard", 1, 0.96, "f2"], ["band_rug_ribbon", 0.96, 0.82, "ground"]] },
];
// A carpet style's layers for one shape. A round rug has no corners (the corner layer stays,
// hidden, for when the rug turns rectangular), a medallion that is round and a little smaller,
// and may have its own field density and borders (c.round).
function carpetLayers(c, rect) {
  const R = rect ? {} : c.round || {};
  const layers = [{ ...c.field, ...(R.n ? { n: R.n } : {}), role: "field" }];
  if (c.centre) {
    const { id, ...cn } = c.centre;
    layers.push({ id, role: "centre", set: 1, centre: { ...CENTRE_DEFAULTS, ...cn, ...(rect ? {} : { stretch: 1, size: R.centre ?? Math.min(0.6, cn.size * 0.9) }) } });
  }
  if (c.corner) {
    const { id, ...cr } = c.corner;
    layers.push({ id, role: "corner", set: 1, corner: { ...CORNER_DEFAULTS, ...cr }, ...(rect ? {} : { hidden: true }) });
  }
  for (const [id, outer, inner, back] of R.rings || c.rings) layers.push(rugRing(id, outer, inner, back));
  return layers;
}
// The rug's own settings for each shape: fringed ends on a rectangle, a bound edge on a round rug.
const carpetRug = (c, rect) => (rect ? { edge: "fringe", fringe: 0.12, size: 0.96, ...c.rect } : { edge: "binding", edgeWidth: 0.35, size: 0.96, ...c.roundRug });
// A carpet style as a starter. Both shapes are laid out at once: the one being made now, and the
// other kept in byShape, so switching between Round rug and Rectangle rug keeps each one's own
// layout and any changes made to it.
function carpetStarter(c, rect) {
  const here = carpetLayers(c, rect), other = carpetLayers(c, !rect);
  const cur = rect ? "rect" : "round", alt = rect ? "round" : "rect";
  const same = here.length === other.length;
  const layers = here.map((l, i) => ({ ...l, byShape: { [cur]: pick(l, LAYER_SHAPE_KEYS), ...(same ? { [alt]: pick(other[i], LAYER_SHAPE_KEYS) } : {}) } }));
  return { label: c.label, make: rect ? "rect" : "rug", ratio: rect ? c.ratio || 0.6 : undefined, colours: c.colours, material: c.material || "rug",
    rug: carpetRug(c, rect), rugByShape: { [cur]: carpetRug(c, rect), [alt]: carpetRug(c, !rect) }, layers };
}
// The carpet styles in the rug panel: a thumbnail, the name and its four main colours.
function carpetPicker(body, rect) {
  const reset = el("button", { className: "ghost wide", type: "button", textContent: rect ? "Standard rectangle rug" : "Standard round rug",
    title: "Start this rug again from the standard layout, keeping your field pattern and colours (Undo brings back the old one)" });
  reset.onclick = () => { closePop(); mutate(() => defaultRug(rect), true); setMode(state.mode); };
  body.append(reset, el("p", { className: "hint", textContent: "Or a carpet style: field, medallion, borders and colours from one tradition, laid out for both round and rectangle rugs. Everything stays editable, and Undo brings your rug back." }));
  let group = "", list = null;
  for (const c of CARPETS) {
    if (c.group !== group) { group = c.group; list = el("div", { className: "carpetlist" }); body.append(el("div", { className: "grouphead", textContent: group }), list); }
    const sw = el("span", { className: "cswatch" }, ...c.colours.slice(0, 4).map((col) => { const i = el("i"); i.style.background = col; return i; }));
    const b = el("button", { className: "carpetrow", type: "button" },
      el("img", { src: thumbOf(c.centre?.id || c.field.id), alt: "", loading: "lazy" }), el("span", { className: "nm", textContent: c.label }), sw, info(c.about));
    b.onclick = () => { closePop(); startFrom(carpetStarter(c, rect)); };
    list.append(b);
  }
}

// The standard rug for each shape, so there is always a known layout to come back to. Keeps the
// field pattern (or puts a trellis there) and the colours; the rug's own settings go back to
// their defaults.
//   Round: field, centre medallion and three rings (a guard stripe, the main band, a guard stripe).
//   Rectangle (3:5, fringed ends): field, medallion, quarter medallions in the corners and the
//   same three borders, mitred at the corners.
function defaultRug(rect) {
  const field = project.layers.find((l) => (l.role || "field") === "field" && !l.hidden) || project.layers.find((l) => state.motifs.get(l.id)?.kind === "cell");
  const fieldId = field?.id || "cell_diamond_trellis";
  const fieldKind = state.byId.get(fieldId)?.kind || state.motifs.get(fieldId)?.kind || "cell";
  const med = state.byId.has("gen_flower_medallion") ? "gen_flower_medallion" : "gen_star12";
  project.rug = { ...RUG_DEFAULTS, on: true, shape: rect ? "rect" : "round", ...(rect ? { ratio: 0.6, edge: "fringe" } : {}) };
  const corner = rect ? "mitre" : RING_DEFAULTS.corner;
  project.layers = [
    { ...DEFAULTS[fieldKind], ...(field || {}), id: fieldId, role: "field", hidden: false, set: field?.set || 0,
      ...(fieldKind === "cell" ? { n: Math.max(field?.n || 1, 5) } : {}) },
    { id: med, ...DEFAULTS.stamp, role: "centre", centre: { ...CENTRE_DEFAULTS, size: rect ? 0.42 : 0.36, back: "f2" }, set: 0 },
    ...(rect ? [{ id: med, ...DEFAULTS.stamp, role: "corner", corner: { ...CORNER_DEFAULTS, back: "f2" }, set: 0 }] : []),
    { id: "p0087_029", ...DEFAULTS.band, role: "ring", ring: { ...RING_DEFAULTS, inner: 0.93, outer: 1, back: "f2", corner }, set: 0 },
    { id: "p0095_008", ...DEFAULTS.band, role: "ring", ring: { ...RING_DEFAULTS, inner: 0.76, outer: 0.93, back: "ground", corner }, set: 0 },
    { id: "p0087_029", ...DEFAULTS.band, role: "ring", ring: { ...RING_DEFAULTS, inner: 0.69, outer: 0.76, back: "f2", corner }, flip: true, set: 0 },
  ];
  state.activeLayer = 0;
  for (const l of project.layers) loadMotif(l.id).then(() => schedule());
}
function starterRug() {
  for (const l of project.layers) { l.role = "field"; if (state.motifs.get(l.id)?.kind === "cell") l.n = Math.max(l.n || 1, 5); }
  const centre = state.byId.has("gen_flower_medallion") ? "gen_flower_medallion" : "gen_star12";
  project.layers.push({ id: centre, ...DEFAULTS.stamp, role: "centre", centre: { ...CENTRE_DEFAULTS, size: 0.36, back: "f2" }, set: 0 });
  project.layers.push({ id: "p0087_029", ...DEFAULTS.band, role: "ring", ring: { inner: 0.93, outer: 1, count: 0, back: "f2" } });
  project.layers.push({ id: "p0095_008", ...DEFAULTS.band, role: "ring", ring: { inner: 0.76, outer: 0.93, count: 0, back: "ground" } });
  project.layers.push({ id: "p0087_029", ...DEFAULTS.band, role: "ring", ring: { inner: 0.69, outer: 0.76, count: 0, back: "f2" }, flip: true });
  for (const l of project.layers) loadMotif(l.id).then(() => schedule());
}

function colourSelect(id, label, value, onChange, allowNone = true) {
  const sel = el("select", { id });
  const opts = [["ground", "Ground"], ["ink", "Ink"], ["f1", "Fill A"], ["f2", "Fill B"]];
  if (allowNone) opts.unshift(["none", "None (see through)"]);
  for (const [v, t] of opts) sel.append(el("option", { value: v, textContent: t, selected: value === v }));
  sel.onchange = () => mutate(() => onChange(sel.value), true);
  return el("div", { className: "field" }, el("label", { htmlFor: id, textContent: label }), sel);
}

// What each role is called on a round and on a rectangular rug.
const ROLE_NAMES = {
  round: { field: "Field", centre: "Centre", ring: "Ring", corner: "Corners", whole: "Whole rug" },
  rect: { field: "Field", centre: "Medallion", corner: "Corners", ring: "Border", whole: "Whole rug" },
};

// Layer controls on a rug: the layer's role, and the centre's or ring's own settings.
function rugLayerControls(host, l, m) {
  const seg = el("div", { className: "seg" });
  const rect = isRect();
  const roles = rect || l.role === "corner" ? ["field", "centre", "corner", "ring"] : ["field", "centre", "ring"];
  if (m?.pic) roles.push("whole");
  const role = roles.includes(l.role) ? l.role : "field";
  for (const k of roles) {
    const b = el("button", { textContent: ROLE_NAMES[rect ? "rect" : "round"][k], className: k === role ? "on" : "" });
    b.onclick = () => mutate(() => {
      l.role = k;
      if (k === "ring" && !l.ring) l.ring = { ...RING_DEFAULTS };
      if (k === "centre" && !l.centre) l.centre = { ...CENTRE_DEFAULTS };
      if (k === "corner" && !l.corner) l.corner = { ...CORNER_DEFAULTS };
    }, true);
    seg.append(b);
  }
  host.append(el("div", { className: "field" }, el("label", { textContent: "On the rug" }), seg));
  const pct = (v) => Math.round(v * 100) + "%";
  if (role === "whole") {
    hintTip(host, rect
      ? "The plate as it is, in its own colours, filling the rug. Ratio sets its proportions; the plate stretches to fit."
      : "The plate as it is, in its own colours, cut to the circle. Show other layers with the eye to put borders or a medallion over it.");
    return true;
  }
  if (role === "centre") {
    const c = { ...CENTRE_DEFAULTS, ...l.centre };
    const setC = (key) => (v) => { l.centre = { ...CENTRE_DEFAULTS, ...l.centre, [key]: v }; };
    slider(host, "Size", c.size, 0.05, 1, 0.01, setC("size"), pct);
    if (rect) slider(host, "Stretch", c.stretch ?? 1, 1, 2.5, 0.05, setC("stretch"), (v) => (v > 1.001 ? v.toFixed(2) + "× long" : "Round"));
    slider(host, "Rotate", l.rot || 0, -180, 180, 1, (v) => { l.rot = v; }, (v) => v + "°");
    host.append(colourSelect("centreBack", "Behind it", c.back, (v) => { l.centre = { ...CENTRE_DEFAULTS, ...l.centre, back: v }; }));
    return true;
  }
  if (role === "corner") {
    const c = { ...CORNER_DEFAULTS, ...l.corner };
    const setK = (key) => (v) => { l.corner = { ...CORNER_DEFAULTS, ...l.corner, [key]: v }; };
    if (!rect) host.append(el("p", { className: "hint warn", textContent: "Corners show on a rectangular rug only. On a round rug this layer is not drawn." }));
    slider(host, "Size", c.size, 0.05, 1.2, 0.01, setK("size"), pct);
    slider(host, "Rotate", l.rot || 0, -180, 180, 1, (v) => { l.rot = v; }, (v) => v + "°");
    host.append(colourSelect("cornerBack", "Behind it", c.back, (v) => { l.corner = { ...CORNER_DEFAULTS, ...l.corner, back: v }; }));
    hintTip(host, "Sits in each corner of the field, inside the borders, mirrored so all four match.");
    return true;
  }
  if (role === "ring") {
    const g = { ...RING_DEFAULTS, ...l.ring };
    const setG = (key) => (v) => { l.ring = { ...RING_DEFAULTS, ...l.ring, [key]: v }; };
    slider(host, "Outer edge", g.outer, 0.02, 1, 0.005, setG("outer"), pct);
    slider(host, "Inner edge", g.inner, 0, 0.99, 0.005, setG("inner"), pct);
    slider(host, rect ? "Repeats along" : "Repeats round", g.count, 0, 96, 1, setG("count"), (v) => (v ? String(v) : "Auto"));
    if (rect) {
      const cs = el("div", { className: "seg" });
      for (const [k, label] of [["mitre", "Mitred"], ["block", "Corner blocks"]]) {
        const b = el("button", { textContent: label, className: (g.corner || "mitre") === k ? "on" : "" });
        b.onclick = () => mutate(() => { l.ring = { ...RING_DEFAULTS, ...l.ring, corner: k }; }, true);
        cs.append(b);
      }
      host.append(el("div", { className: "field" }, el("label", { textContent: "Corners" }), cs));
    }
    if (m.kind === "stamp") slider(host, "Motif size", l.scale ?? 0.9, 0.2, 1.4, 0.01, (v) => { l.scale = v; }, pct);
    host.append(colourSelect("ringBack", "Behind it", g.back, (v) => { l.ring = { ...RING_DEFAULTS, ...l.ring, back: v }; }));
    return true;
  }
  return false;
}

function setLayout(key) {
  mutate(() => {
    project.layout = key;
    const L = LAYOUTS[key];
    for (const l of project.layers) {
      if (state.motifs.get(l.id)?.kind !== "stamp") continue;
      l.x = L.pos[0]; l.y = L.pos[1]; l.scale = L.scale; l.rot = 0;
    }
  }, true);
}

// Small line icons, drawn in the text colour.
const svgI = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  up: svgI('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  eye: svgI('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svgI('<path d="M3 3l18 18M10.6 5.1A10.5 10.5 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.1 3.9M6.6 6.6A16.6 16.6 0 0 0 2 12s3.6 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  x: svgI('<path d="M6 6l12 12M18 6L6 18"/>'),
  tile: svgI('<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>'),
  patch: svgI('<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>'),
  trim: svgI('<path d="M3 6h18"/><path d="M3 10c0 3 2.2 5 4.5 5S12 13 12 10c0 3 2.2 5 4.5 5S21 13 21 10V6"/><path d="M3 6v4"/>'),
  rug: svgI('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>'),
  rect: svgI('<rect x="3" y="6" width="18" height="12" rx="1"/><rect x="6" y="9" width="12" height="6"/><path d="M1.5 8v8M22.5 8v8"/>'),
  undo: svgI('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  redo: svgI('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
  dice: svgI('<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.1" fill="currentColor"/><circle cx="15" cy="15" r="1.1" fill="currentColor"/><circle cx="15" cy="9" r="1.1" fill="currentColor"/><circle cx="9" cy="15" r="1.1" fill="currentColor"/>'),
  download: svgI('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  lock: svgI('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  design: svgI('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 10v10"/>'),
  colour: svgI('<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-2 0-1.4-1.2-1.6-1.2-3 0-1.1.9-2 2-2H17a4 4 0 0 0 4-4c0-4-4-7-9-7z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>'),
  material: svgI('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'),
  flat: svgI('<rect x="5" y="5" width="14" height="14" rx="1.5"/>'),
  lit: svgI('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  cube: svgI('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'),
  sun: svgI('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svgI('<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>'),
  search: svgI('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
  grid: svgI('<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/>'),
};
function iconEl(k) {
  const t = document.createElement("template");
  t.innerHTML = ICONS[k];
  return t.content.firstChild;
}

// Icons on the fixed controls: the top bar, the view bar and the panel tabs.
function decorate() {
  const put = (sel, k) => { const e = document.querySelector(sel); if (e) e.prepend(iconEl(k)); };
  for (const k of ["tile", "patch", "trim", "rug", "rect"]) put(`#makeKind [data-make=${k}]`, k);
  $("undo").replaceChildren(iconEl("undo"));
  $("redo").replaceChildren(iconEl("redo"));
  put("#randomize", "dice");
  put("#exportOpen", "download");
  put("#keep > summary", "lock");
  put("#cmdOpen", "search");
  put("#panelTabs [data-tab=design]", "design");
  put("#panelTabs [data-tab=colour]", "colour");
  put("#panelTabs [data-tab=material]", "material");
  put("#viewMode [data-mode=color]", "flat");
  put("#viewMode [data-mode=lit]", "lit");
  put('#viewMode [data-mode="3d"]', "cube");
  put("#mapsMenu > summary", "material");
}

// Dye house (light) or Night loom (dark), remembered in this browser. Dye house is the default.
const THEME_KEY = "motifloom.theme";
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  $("themeToggle").replaceChildren(iconEl(t === "light" ? "moon" : "sun"));
  $("themeToggle").title = t === "light" ? "Dark theme" : "Light theme";
  // The 3D backdrop follows the theme; its Dark / Light buttons still override it.
  if (state.viewer) {
    state.viewer.view.backdrop = t;
    $("backdrop").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.bg === t));
    if (glMode()) paintView();
  }
  try { localStorage.setItem(THEME_KEY, t); } catch { /* preference only */ }
}
function wireTheme() {
  let t = "light";
  try { t = localStorage.getItem(THEME_KEY) || "light"; } catch { /* preference only */ }
  applyTheme(t);
  $("themeToggle").onclick = () => applyTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
}

// First visit: a short card on how the Studio flows.
const WELCOME_KEY = "motifloom.welcomed";
function wireWelcome() {
  let seen = false;
  try { seen = !!localStorage.getItem(WELCOME_KEY); } catch { /* show it */ }
  $("welcome").hidden = seen;
  $("welcomeClose").onclick = () => { $("welcome").hidden = true; try { localStorage.setItem(WELCOME_KEY, "1"); } catch { /* ignore */ } };
}

// Ctrl+K: find any setting, palette, layout, material, style or library pattern by name.
function commands() {
  const C = [];
  const add = (label, kind, run, extra = {}) => C.push({ label, kind, run, ...extra });
  add("Randomize", "Action", randomize, { keys: "R" });
  add("New seed", "Action", newSeed, { keys: "S" });
  add("Undo", "Action", undo, { keys: "Ctrl Z" });
  add("Redo", "Action", redo, { keys: "Ctrl Y" });
  add("Export the texture set", "Action", () => $("exportOpen").click());
  add("Add a layer", "Action", () => $("addLayer").click());
  add("Add a rug border or ring", "Action", () => { if (!project.rug?.on) setMake("rect"); $("addRing").click(); });
  add("Made by hand (rug realism)", "Panel", () => { if (!project.rug?.on) setMake("rect"); goTab("material"); $("secReal").scrollIntoView({ block: "start" }); }, { icon: "material" });
  add("Import artwork", "Action", () => { if ($("importForm").hidden) $("importToggle").click(); $("importFile").focus(); });
  add("Switch light or dark theme", "Action", () => $("themeToggle").click());
  add("Show the shortcuts", "Action", () => $("keysDialog").showModal(), { keys: "?" });
  add("Show the welcome card", "Action", () => { $("welcome").hidden = false; });
  for (const [k, t] of Object.entries(MAKES)) add(`Make a ${t.toLowerCase()}`, "Make", () => setMake(k), { icon: k });
  add("New from carpet style…", "Carpet style", () => { if (!project.rug?.on) setMake("rect"); goTab("design"); openCarpets(); }, { icon: "rect" });
  for (const c of CARPETS) add(`Carpet: ${c.label}`, "Carpet style", () => startFrom(carpetStarter(c, isRect() || !project.rug?.on)), { icon: "rect" });
  for (const st of STARTERS) add(`Start: ${st.label}`, "Starter", () => startFrom(st), { icon: st.make === "tile" ? "tile" : st.make === "rect" ? "rect" : st.make });
  for (const [k, t] of [["design", "Design"], ["colour", "Colour"], ["material", "Material"]])
    add(`${t} panel`, "Panel", () => $("panelTabs").querySelector(`[data-tab=${k}]`).click(), { icon: k });
  for (const [m, t, i] of [["color", "Flat view", "flat"], ["lit", "Lit view", "lit"], ["3d", "3D view", "cube"], ["mask", "ID mask map"], ["height", "Height map"], ["normal", "Normal map"]])
    add(t, "View", () => setMode(m), { icon: i });
  for (const [k, t] of [["cloth", "Cloth"], ["sphere", "Sphere"], ["blanket", "Blanket"], ["teddy", "Teddy bear"], ["pillow", "Pillow"]])
    add(`3D model: ${t}`, "View", () => { setMode("3d"); setShape(k); }, { icon: "cube" });
  const toPlace = () => { goTab("design"); setInspTab("place"); };
  add("Choose a repeat…", "Layout", () => { toPlace(); openLayouts(); }, { icon: "grid" });
  for (const [k, L] of Object.entries(LAYOUTS)) add(`Layout: ${L.name} (${L.label})`, "Layout", () => { setLayout(k); toPlace(); });
  for (const [k, t] of [["place", "Place"], ["look", "Look"], ["extras", "Extras"]]) add(`Layer: ${t}`, "Panel", () => { goTab("design"); setInspTab(k); }, { icon: "design" });
  for (const [n, ...cols] of PALETTES) add(`Palette: ${n}`, "Colour", () => usePalette(n, cols), { swatch: cols });
  for (const [k, st] of Object.entries(STYLES)) add(`Style: ${st.label}`, "Randomize", () => $("styles").querySelector(`[data-style="${k}"]`).click());
  for (const [k, p] of Object.entries(MATERIAL_PRESETS)) add(`Material: ${p.label}`, "Material", () => $("presets").querySelector(`[data-key="${k}"]`)?.click());
  return C;
}
function wireCommands() {
  const dlg = $("cmdk"), input = $("cmdInput"), list = $("cmdList");
  let all = [], shown = [], sel = 0;
  const paint = () => {
    list.replaceChildren(...shown.map((c, i) => {
      const b = el("button", { className: "cmd" + (i === sel ? " sel" : ""), type: "button", role: "option" });
      if (c.img) b.append(el("img", { src: c.img, alt: "" }));
      else if (c.swatch) b.append(el("i", { className: "sw" }, ...c.swatch.map((col) => { const x = el("b"); x.style.background = col; return x; })));
      else if (c.icon && ICONS[c.icon]) b.append(iconEl(c.icon));
      b.append(el("span", { textContent: c.label }), el("span", { className: "k", textContent: c.keys || c.kind }));
      b.onmouseenter = () => { sel = i; list.querySelectorAll(".cmd").forEach((x, j) => x.classList.toggle("sel", j === i)); };
      b.onclick = () => run(c);
      return b;
    }));
    if (!shown.length) list.append(el("p", { className: "cmdempty", textContent: "Nothing matches. Try a family, a palette or a material name." }));
    list.querySelector(".cmd.sel")?.scrollIntoView({ block: "nearest" });
  };
  const filter = () => {
    const q = input.value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    const hit = (t) => words.every((w) => t.includes(w));
    let res = q ? all.filter((c) => hit((c.label + " " + c.kind).toLowerCase())) : all.filter((c) => ["Action", "Make", "Panel", "View"].includes(c.kind)).slice(0, 18).concat(all.filter((c) => c.kind === "Starter"));
    if (q.length > 1) {
      const lib = approved().filter((c) => hit((name(c) + " " + c.family).toLowerCase())).slice(0, 30)
        .map((c) => ({ label: name(c), kind: c.user ? "Your artwork" : c.family, img: `/data/svg/${c.id}.svg`, run: () => setLayerMotif(c.id) }));
      res = [...res, ...lib];
      res.sort((a, b) => (b.label.toLowerCase().startsWith(q) || b.label.toLowerCase().includes(": " + q)) - (a.label.toLowerCase().startsWith(q) || a.label.toLowerCase().includes(": " + q)));
    }
    shown = res.slice(0, 60);
    sel = 0;
    paint();
  };
  const run = (c) => { dlg.close(); c.run(); };
  const open = () => { all = commands(); input.value = ""; filter(); dlg.showModal(); input.focus(); };
  input.oninput = filter;
  input.onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % Math.max(1, shown.length);
      list.querySelectorAll(".cmd").forEach((x, j) => x.classList.toggle("sel", j === sel));
      list.querySelector(".cmd.sel")?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && shown[sel]) { e.preventDefault(); run(shown[sel]); }
  };
  dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
  $("cmdOpen").onclick = open;
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !$("studio").hidden) { e.preventDefault(); dlg.open ? dlg.close() : open(); }
  });
  $("dragHint").onclick = () => $("keysDialog").showModal();
  $("keysClose").onclick = () => $("keysDialog").close();
  $("keysDialog").onclick = (e) => { if (e.target === $("keysDialog")) $("keysDialog").close(); };
}

function renderLayers() {
  const host = $("layers");
  host.replaceChildren(...project.layers.map((l, i) => {
    const c = state.byId.get(baseId(l.id));
    const m = state.motifs.get(l.id);
    const kindName = { stamp: "Motif", band: "Border", cell: "Pattern" }[m?.kind || c?.kind] || "";
    const onRug = project.rug?.on && (isRect() || !project.rug.braid);
    const names = ROLE_NAMES[isRect() ? "rect" : "round"], roleKey = names[l.role] ? l.role : "field";
    const rugRole = onRug ? names[roleKey] : "";
    const badge = el("span", { className: "badge" + (rugRole ? " role-" + roleKey : ""), textContent: rugRole || kindName });
    if (onRug && roleKey === "corner" && !isRect()) { badge.title = "Shows on a rectangular rug only"; badge.style.opacity = 0.5; }
    // The chip shows the layer's colour set: its Ink, Fill A and Fill B.
    const base = 1 + 3 * (l.set || 0);
    const chip = el("span", { className: "setchip", title: `Colour set ${(l.set || 0) + 1}` },
      ...project.palette.slice(base, base + 3).map((col) => { const b = el("b"); b.style.background = col; return b; }));
    const row = el("div", { className: "layer" + (i === state.activeLayer ? " on" : "") + (l.hidden ? " off" : "") },
      el("img", { src: thumbOf(l.id), alt: "" }), chip,
      el("span", { className: "nm" }, el("span", { className: "t", textContent: c ? name(c) : l.id }), badge));
    const up = el("button", { className: "icon", innerHTML: ICONS.up, title: "Move up", ariaLabel: "Move up", disabled: i === project.layers.length - 1 });
    const eye = el("button", { className: "icon", innerHTML: l.hidden ? ICONS.eyeOff : ICONS.eye, title: l.hidden ? "Show" : "Hide", ariaLabel: l.hidden ? "Show" : "Hide" });
    const del = el("button", { className: "icon", innerHTML: ICONS.x, title: "Remove layer", ariaLabel: "Remove layer", disabled: project.layers.length === 1 });
    row.append(up, eye, del);
    row.onclick = () => { state.activeLayer = i; renderPanels(); };
    up.onclick = (e) => { e.stopPropagation(); mutate(() => {
      [project.layers[i], project.layers[i + 1]] = [project.layers[i + 1], project.layers[i]];
      state.activeLayer = i + 1;
    }, true); };
    eye.onclick = (e) => { e.stopPropagation(); mutate(() => { l.hidden = !l.hidden; }, true); };
    del.onclick = (e) => { e.stopPropagation(); mutate(() => {
      project.layers.splice(i, 1);
      state.activeLayer = Math.min(state.activeLayer, project.layers.length - 1);
    }, true); };
    return row;
  }));
  secNote("secLayers", project.layers.length > 1 ? String(project.layers.length) : "");
  // A braided rug ignores the layers. On any other rug, borders (rings) are added here too.
  $("secLayers").classList.toggle("none", braided());
  const ring = $("addRing");
  ring.hidden = !project.rug?.on || braided();
  ring.textContent = isRect() ? "Add border" : "Add ring";
  ring.title = isRect() ? "Add a border just inside the innermost one" : "Add a ring just inside the innermost one";
  renderLayerControls();
}

// The selected layer's inspector, in three tabs (the last one used is remembered):
//   Place: its role on a rug and where it sits (the repeat, size, turn, position, ring edges);
//   Look: a generated pattern's shape, line, fills, colour set, gradient and finish;
//   Extras: scrollwork, symmetry cleanup and the plate's own colours.
const INSP_KEY = "motifloom.inspTab", INSP_TABS = ["place", "look", "extras"];
let inspTab = "place";
try { inspTab = INSP_TABS.includes(localStorage.getItem(INSP_KEY)) ? localStorage.getItem(INSP_KEY) : "place"; } catch { /* preference only */ }
function setInspTab(t) {
  inspTab = INSP_TABS.includes(t) ? t : "place";
  try { localStorage.setItem(INSP_KEY, inspTab); } catch { /* preference only */ }
  if ($("secLayer").classList.contains("folded")) $("secLayer").querySelector(".sechead").click();
  renderLayerControls();
}
const rugPlaced = (l) => !!project.rug?.on && RUG_PLACED.includes(l.role);
function renderLayerControls() {
  const host = $("layerControls");
  host.replaceChildren();
  const l = project.layers[state.activeLayer];
  const m = l && state.motifs.get(l.id);
  $("secLayer").classList.toggle("none", !m || braided());
  if (!m) return;
  const lc = state.byId.get(baseId(l.id));
  secNote("secLayer", lc ? name(lc) : l.id);
  const extras = (m.kind === "stamp" && !rugPlaced(l) && l.scroll?.on) || (m.clean && l.clean);
  $("inspTabs").querySelectorAll("button").forEach((b) => {
    b.classList.toggle("on", b.dataset.insp === inspTab);
    b.classList.toggle("dot", b.dataset.insp === "extras" && !!extras);
  });
  if (inspTab === "look") lookControls(host, l, m);
  else if (inspTab === "extras") extrasControls(host, l, m);
  else placeControls(host, l, m);
}
function placeControls(host, l, m) {
  const pct = (v) => Math.round(v * 100) + "%";
  // On a rug the role comes first; a centre, corner or ring sets its own place.
  if (project.rug?.on && !braided() && rugLayerControls(host, l, m)) return;
  if (m.kind === "stamp") {
    repeatRow(host);
    slider(host, "Scale", l.scale, 0.05, 1.6, 0.01, (v) => { l.scale = v; }, pct);
    slider(host, "Rotate", l.rot, -180, 180, 1, (v) => { l.rot = v; }, (v) => v + "°");
    slider(host, "Position X", l.x, 0, 1, 0.005, (v) => { l.x = v; }, (v) => v.toFixed(2));
    slider(host, "Position Y", l.y, 0, 1, 0.005, (v) => { l.y = v; }, (v) => v.toFixed(2));
  } else if (m.kind === "band") {
    slider(host, "Repeats", l.n, 1, 16, 1, (v) => { l.n = v; });
    slider(host, "Rows", l.rows, 1, 12, 1, (v) => { l.rows = v; });
    slider(host, "Height", l.yscale, 0.3, 2.5, 0.01, (v) => { l.yscale = v; }, pct);
    slider(host, "Offset Y", l.y, 0, 1, 0.005, (v) => { l.y = v; }, (v) => v.toFixed(2));
  } else {
    slider(host, "Repeats", l.n, 1, 16, 1, (v) => { l.n = v; });
    slider(host, "Offset X", l.x, 0, 1, 0.005, (v) => { l.x = v; }, (v) => v.toFixed(2));
    slider(host, "Offset Y", l.y, 0, 1, 0.005, (v) => { l.y = v; }, (v) => v.toFixed(2));
  }
}
function lookControls(host, l, m) {
  shapeControls(host, l);
  host.append(subhead("Line and fills"));
  slider(host, "Line weight", l.weight || 0, -12, 30, 1, (v) => { if (v) l.weight = v; else delete l.weight; },
    (v) => (v > 0 ? "+" + v : v < 0 ? "−" + -v : "As drawn"));
  const sel = el("select", { id: "slot" });
  [["ink", "Ink"], ["f1", "Fill A"], ["f2", "Fill B"], ["ground", "Ground"]].forEach(([v, t]) =>
    sel.append(el("option", { value: v, textContent: t, selected: l.inkSlot === v })));
  sel.onchange = () => mutate(() => { l.inkSlot = sel.value; });
  host.append(el("div", { className: "field" }, el("label", { htmlFor: "slot", textContent: "Line colour" }), sel));
  const toggles = el("div", { className: "toggles" });
  if (m.kind !== "cell") toggle(toggles, "Flip", l.flip, (v) => { l.flip = v; });
  toggle(toggles, "Swap fills", l.swap, (v) => { l.swap = v; });
  host.append(toggles);
  host.append(subhead("Colour"));
  const sets = el("div", { className: "seg" });
  for (let s = 0; s < MAX_SETS; s++) {
    const b = el("button", { textContent: String(s + 1), className: (l.set || 0) === s ? "on" : "", title: `Colour set ${s + 1}` });
    b.onclick = () => mutate(() => { if (s) l.set = s; else delete l.set; ensureSets(); }, true);
    sets.append(b);
  }
  host.append(el("div", { className: "field" }, tipOn(el("label", { textContent: "Colour set" }),
    "Each set has its own Ink, Fill A and Fill B colours and materials. Put layers in different sets to colour or stitch them differently."), sets));
  gradientControls(host, l, m);
  if (!rugPlaced(l) || l.role === "whole") effectControls(host, l);
}
function extrasControls(host, l, m) {
  let any = false;
  if (m.kind === "stamp" && !rugPlaced(l)) { scrollControls(host, l); any = true; }
  if (m.clean) {
    host.append(subhead("Symmetry"));
    const t = el("div", { className: "toggles" });
    toggle(t, `Symmetry cleanup (${m.sym}-fold)`, l.clean, (v) => { l.clean = v; });
    host.append(t);
    hintTip(host, "Averages the traced motif round its centre, so a slightly uneven scan comes out evenly.");
    any = true;
  }
  if (m.colours) {
    // Book patterns carry the colours of the plate they were traced from.
    host.append(subhead("Plate colours"));
    const use = el("button", { className: "ghost small wide", type: "button", textContent: "Use the plate's colours",
      title: "Set the ground and this layer's Ink, Fill A and Fill B to the colours printed in the book" });
    use.onclick = () => mutate(() => {
      const c = m.colours, base = 1 + 3 * (l.set || 0);
      project.palette[0] = c.ground;
      project.palette[base] = c.ink || project.palette[base];
      project.palette[base + 1] = c.f1 || c.ink || project.palette[base + 1];
      project.palette[base + 2] = c.f2 || c.f1 || project.palette[base + 2];
    }, true);
    host.append(use);
    any = true;
  }
  if (!any) host.append(el("p", { className: "hint", textContent: "Nothing extra for this layer. Scrollwork is for motif layers in the field; symmetry cleanup and plate colours for traced book patterns." }));
}

// Scrollwork (after Owen Jones's Chinese ornament): the layout fixes the principal flowers; a
// continuous stem joins them, leaves spring from it, and buds, curls and dots fill what is left.
function scrollControls(host, l) {
  const sc = { ...SCROLL_DEFAULTS, ...l.scroll };
  host.append(subhead("Scroll"));
  const box = host;
  const set = (k) => (v) => { l.scroll = { ...SCROLL_DEFAULTS, ...l.scroll, [k]: v }; };
  const t = el("div", { className: "toggles" });
  toggle(t, "Join the motifs with a flowing stem", sc.on, (v) => { l.scroll = { ...sc, on: v }; });
  box.append(t);
  if (!sc.on) {
    hintTip(box, "Chinese scrollwork: the layout places the flowers, a stem winds between them, leaves grow from it and curls, buds and dots fill the gaps.");
    return;
  }
  const pct = (v) => Math.round(v * 100) + "%";
  slider(box, "Branches", sc.branches, 1, 4, 1, set("branches"), (v) => (v === 1 ? "1 per flower" : v + " per flower"));
  slider(box, "Wave", sc.wave, 0, 1.2, 0.01, set("wave"), pct);
  slider(box, "Stem weight", sc.stem, 0.3, 3, 0.05, set("stem"), pct);
  slider(box, "Leaves", sc.leaves, 0, 1.5, 0.05, set("leaves"), pct);
  slider(box, "Leaf size", sc.leafSize, 0.4, 2.5, 0.05, set("leafSize"), pct);
  slider(box, "Buds", sc.buds, 0, 1, 0.05, set("buds"), pct);
  slider(box, "Fill", sc.fill, 0, 1, 0.05, set("fill"), (v) => (v < 0.15 ? "Open" : v > 0.85 ? "Dense" : pct(v)));
  slider(box, "Variation", sc.seed, 1, 99, 1, set("seed"));
  for (const [k, label] of [["leafCol", "Leaf colour"], ["budCol", "Bud colour"]]) {
    const id = "sc" + k, sel = el("select", { id });
    [["ink", "Ink"], ["f1", "Fill A"], ["f2", "Fill B"]].forEach(([v, tx]) => sel.append(el("option", { value: v, textContent: tx, selected: sc[k] === v })));
    sel.onchange = () => mutate(() => { l.scroll = { ...SCROLL_DEFAULTS, ...l.scroll, [k]: sel.value }; });
    box.append(el("div", { className: "field" }, el("label", { htmlFor: id, textContent: label }), sel));
  }
}

// Finish: an effect worked on the layer's pixels (ikat bleed, cross stitch).
function effectControls(host, l) {
  const id = "effect";
  const sel = el("select", { id });
  for (const [v, t] of Object.entries(EFFECT_LABELS)) sel.append(el("option", { value: v, textContent: t, selected: (l.effect || "") === v }));
  sel.onchange = () => mutate(() => { if (sel.value) l.effect = sel.value; else delete l.effect; }, true);
  host.append(el("div", { className: "field" }, el("label", { htmlFor: id, textContent: "Finish" }), sel));
  if (l.effect === "ikat") slider(host, "Bleed", l.effectAmt ?? 0.5, 0.05, 1.5, 0.05, (v) => { l.effectAmt = v; }, (v) => Math.round(v * 100) + "%");
  if (l.effect === "stitch") slider(host, "Stitches across", l.stitches || 64, 16, 192, 4, (v) => { l.stitches = v; });
}

// Pattern shape: a generated pattern's own parameters, rebuilt live by the server.
function shapeControls(host, l) {
  const c = genOf(l.id);
  if (!c) return;
  const box = el("div", { className: "shape" });
  const status = el("span", { className: "hint inline", role: "status" });
  box.append(el("div", { className: "row" }, el("h3", { textContent: "Pattern shape" }), status));
  if (state.genDown) {
    box.append(el("p", { className: "hint", textContent: "This Studio server is an older build, so it cannot rebuild patterns. Restart it from serve.py or a rebuilt MotifLoom.exe." }));
    host.append(box);
    return;
  }
  const vals = paramsOf(l.id);
  let timer = 0, token = 0;
  const apply = async (values, rerender = false) => {
    const id = variantId(l.id, values), my = ++token;
    status.textContent = "Building…";
    await loadMotif(id);
    if (my !== token || !project.layers.includes(l)) return;
    status.textContent = "";
    l.id = id;
    const img = document.querySelector("#layers .layer.on img");
    if (img) img.src = thumbOf(id);
    if (rerender) renderLayerControls();
    schedule();
    persist();
  };
  for (const [k, label, lo, hi, step] of c.params) {
    if (k === "seed") continue;
    const dp = String(step).split(".")[1]?.length || 0;
    slider(box, label, vals[k], lo, hi, step, (v) => {
      vals[k] = v;
      clearTimeout(timer);
      timer = setTimeout(() => apply({ ...vals }), 200);
    }, (v) => (+v).toFixed(dp));
  }
  const btns = el("div", { className: "btnrow" });
  const btn = (text, title, fn) => { const b = el("button", { className: "ghost small", textContent: text, title, type: "button" }); b.onclick = fn; btns.append(b); return b; };
  if (c.params.some(([k]) => k === "seed")) btn(`New seed (${vals.seed})`, "Deal a new random layout (S)", () => { pushHistory(); apply(randomParams({ params: c.params.filter(([k]) => k === "seed") }, vals), true); });
  btn("Surprise", "Every shape setting at random", () => { pushHistory(); apply(randomParams(c, vals, 1), true); });
  btn("Variations", "Six takes on this pattern to pick from", () => showVariations(l, c, vals, grid));
  if (l.id.includes("~")) btn("Reset", "Back to the library version", () => { pushHistory(); apply({}, true); });
  btn("Shape Lab", "Play with this pattern large, in its own view", () => openLab(l.id));
  box.append(btns);
  const grid = el("div", { className: "variations" });
  box.append(grid);
  if (state.variations?.base === c.id) fillVariations(l, grid, state.variations.ids);
  host.append(box);
}

function showVariations(l, c, vals, grid) {
  const ids = [...new Set(Array.from({ length: 6 }, (_, i) => variantId(c.id, randomParams(c, vals, i < 3 ? 0.35 : 0.8))))];
  state.variations = { base: c.id, ids };
  fillVariations(l, grid, ids);
}

function fillVariations(l, grid, ids) {
  grid.replaceChildren(...ids.map((id) => {
    const b = el("button", { className: "var" + (id === l.id ? " on" : ""), type: "button", title: "Use this one" }, el("span", { className: "spin", textContent: "…" }));
    loadMotif(id).then(() => b.replaceChildren(el("img", { src: thumbOf(id), alt: "" })));
    b.onclick = async () => {
      await loadMotif(id);
      if (!project.layers.includes(l)) return;
      mutate(() => { l.id = id; }, true);
    };
    return b;
  }));
}

// Gradient: each of the layer's colours runs to a second colour across every motif.
const GRAD_MIX = [["partner", "Into the other fill"], ["hue", "Round the colour wheel"], ["light", "Light to dark"]];
function gradientControls(host, l, m) {
  const g = l.grad || {};
  const type = el("select", { id: "gradType" });
  [["", "None"], ["linear", "Linear"], ["radial", "Radial"]].forEach(([v, t]) => type.append(el("option", { value: v, textContent: t, selected: (g.type || "") === v })));
  type.onchange = () => mutate(() => {
    if (type.value) l.grad = { mix: "partner", amt: 0.7, angle: 90, ...l.grad, type: type.value };
    else delete l.grad;
  }, true);
  host.append(el("div", { className: "field" }, el("label", { htmlFor: "gradType", textContent: "Gradient" }), type));
  if (!g.type) return;
  const mix = el("select", { id: "gradMix" });
  GRAD_MIX.forEach(([v, t]) => mix.append(el("option", { value: v, textContent: t, selected: (g.mix || "partner") === v })));
  mix.onchange = () => mutate(() => { l.grad.mix = mix.value; });
  host.append(el("div", { className: "field" }, el("label", { htmlFor: "gradMix", textContent: "Gradient colours" }), mix));
  slider(host, "Gradient amount", g.amt ?? 0.7, 0.1, 1, 0.01, (v) => { l.grad.amt = v; }, (v) => Math.round(v * 100) + "%");
  if (g.type === "linear") {
    if (m.kind === "cell") slider(host, "Gradient direction", g.angle ?? 90, 0, 90, 90, (v) => { l.grad.angle = v; }, (v) => (v ? "Down" : "Across"));
    else slider(host, "Gradient angle", g.angle ?? 90, -180, 180, 5, (v) => { l.grad.angle = v; }, (v) => v + "°");
  }
}

function renderColour() {
  const labels = ["Ground", ...ZONE_LABELS];
  $("swatches").replaceChildren(...project.palette.slice(0, 1 + 3 * setsUsed()).map((c, i) => {
    const input = el("input", { type: "color", value: c, ariaLabel: labels[i] });
    let started = false;
    input.oninput = () => {
      if (!started) { pushHistory(); started = true; }
      project.palette[i] = input.value;
      schedule();
      persist();
    };
    input.onchange = () => { started = false; state.paletteName = null; paletteNote(); renderGradEditor(); };
    // Under each colour: its gradient, if it has one, and the button that opens the editor.
    const g = project.colourGrads?.[i];
    const gb = el("button", { type: "button", className: "gradbtn" + (g?.type ? " has" : "") + (state.gradPick === i ? " open" : ""),
      title: g?.type ? `${labels[i]}: ${g.type} gradient. Click to adjust` : `Give ${labels[i]} a gradient`, ariaLabel: `Gradient for ${labels[i]}` });
    gb.style.background = g?.type ? `linear-gradient(90deg, ${c}, ${g.to})` : "";
    if (!g?.type) gb.textContent = "Gradient";
    gb.onclick = (e) => { e.preventDefault(); state.gradPick = state.gradPick === i ? null : i; renderColour(); };
    return el("div", { className: "swatch" }, el("label", {}, input, labels[i]), gb);
  }));
  renderGradEditor();
  const card = ([n, ...cols]) => {
    const b = el("button", { className: "pal", title: n },
      el("i", {}, ...cols.map((c) => { const s = el("b"); s.style.background = c; return s; })),
      el("span", { textContent: n }));
    b.onclick = () => usePalette(n, cols);
    return b;
  };
  const recent = recentPalettes().map((n) => PALETTES.find((p) => p[0] === n)).filter(Boolean);
  const host = $("palettes");
  host.replaceChildren();
  if (recent.length) host.append(el("p", { className: "sub", textContent: "Recent" }), el("div", { className: "palgrid" }, ...recent.map(card)));
  const all = el("details", { className: "fold", open: !!state.palettesOpen });
  all.ontoggle = () => { state.palettesOpen = all.open; };
  all.append(el("summary", {}, el("span", { textContent: "All palettes" }), el("span", { className: "n", textContent: PALETTES.length })));
  for (const [title, a, b] of PALETTE_GROUPS)
    all.append(el("p", { className: "sub", textContent: title }), el("div", { className: "palgrid" }, ...PALETTES.slice(a, b).map(card)));
  host.append(all);
  paletteNote();
}

// The gradient editor for one colour of the palette: the kind (none, linear, radial), the colour
// it runs into, a bar to drag where the half-way colour falls, and a dial for the direction.
function renderGradEditor() {
  const host = $("gradEditor"), i = state.gradPick, labels = ["Ground", ...ZONE_LABELS];
  if (i == null || i >= 1 + 3 * setsUsed()) { host.hidden = true; return; }
  host.hidden = false;
  const from = project.palette[i], g = project.colourGrads?.[i] || {};
  const decal = !!(project.rug?.on || project.patch?.on);
  // Live edits: the first change pushes undo, then each one redraws and saves.
  let started = false;
  const live = (fn) => {
    if (!started) { pushHistory(); started = true; }
    project.colourGrads ??= {};
    project.colourGrads[i] = { type: "linear", to: gradientEnd(from, null, "light", 0.8), angle: 90, mid: 0.5, ...project.colourGrads[i] };
    fn(project.colourGrads[i]);
    schedule(); persist();
  };
  const done = () => { started = false; renderColour(); };
  const kinds = el("div", { className: "seg" }, ...[["", "None"], ["linear", "Linear"], ["radial", "Radial"]].map(([v, t]) => {
    const b = el("button", { type: "button", textContent: t, className: (g.type || "") === v ? "on" : "" });
    b.onclick = () => {
      if (!v) mutate(() => { delete project.colourGrads[i]; });
      else { live((q) => { q.type = v; }); }
      done();
    };
    return b;
  }));
  host.replaceChildren(el("div", { className: "gradhead" }, el("b", { textContent: `${labels[i]} gradient` }), kinds,
    el("button", { type: "button", className: "ghost small", textContent: "✕", title: "Close", onclick: () => { state.gradPick = null; renderColour(); } })));
  if (!g.type) {
    host.append(el("p", { className: "sub", textContent: decal ? "Runs right across the rug: pick Linear or Radial." : "Runs across the tile and back, so the repeat stays seamless: pick Linear or Radial." }));
    return;
  }
  // The bar: the start colour (this palette colour), the end colour, and a handle for the middle.
  const startIn = el("input", { type: "color", value: from, title: `Start: ${labels[i]}` });
  startIn.oninput = () => { if (!started) { pushHistory(); started = true; } project.palette[i] = startIn.value; paint(); schedule(); persist(); };
  startIn.onchange = done;
  const endIn = el("input", { type: "color", value: g.to, title: "End colour" });
  endIn.oninput = () => { live((q) => { q.to = endIn.value; }); paint(); };
  endIn.onchange = done;
  const bar = el("div", { className: "gradbar", title: "Drag to move the half-way colour" }), knob = el("i");
  bar.append(knob);
  const paint = () => {
    const q = project.colourGrads?.[i] || g, m = q.mid ?? 0.5;
    bar.style.background = `linear-gradient(90deg, ${project.palette[i]}, ${mixHex(project.palette[i], q.to, 0.5)} ${m * 100}%, ${q.to})`;
    knob.style.left = m * 100 + "%";
  };
  paint();
  bar.onpointerdown = (e) => {
    try { bar.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    const set = (ev) => { const r = bar.getBoundingClientRect(); live((q) => { q.mid = Math.min(0.95, Math.max(0.05, (ev.clientX - r.left) / r.width)); }); paint(); };
    set(e);
    bar.onpointermove = set;
    bar.onpointerup = () => { bar.onpointermove = null; done(); };
  };
  host.append(el("div", { className: "gradrow" }, startIn, bar, endIn));
  const swap = el("button", { type: "button", className: "ghost small", textContent: "Swap ends", title: "The end colour becomes this colour, and this colour the end" });
  swap.onclick = () => { mutate(() => { const q = project.colourGrads[i]; [project.palette[i], q.to] = [q.to, project.palette[i]]; }); done(); };
  const row = el("div", { className: "gradrow2" });
  if (g.type === "linear") {
    if (decal) {
      // The dial: drag round it to point the gradient; it snaps to every 15 degrees.
      const dial = el("div", { className: "graddial", title: "Drag round to set the direction" }), hand = el("i");
      dial.append(hand);
      const angTxt = el("span", { className: "sub" });
      const show = () => { const a = ((((project.colourGrads[i].angle ?? 90) % 360) + 360) % 360); hand.style.transform = `rotate(${a}deg)`; angTxt.textContent = `${a}°`; };
      show();
      dial.onpointerdown = (e) => {
        try { dial.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
        const set = (ev) => {
          const r = dial.getBoundingClientRect(), a = (Math.atan2(ev.clientY - r.top - r.height / 2, ev.clientX - r.left - r.width / 2) * 180) / Math.PI;
          live((q) => { q.angle = (((Math.round(a / 15) * 15) % 360) + 360) % 360; }); show();
        };
        set(e);
        dial.onpointermove = set;
        dial.onpointerup = () => { dial.onpointermove = null; done(); };
      };
      row.append(dial, angTxt);
    } else {
      const down = Math.round((((g.angle ?? 90) % 180) + 180) % 180 / 90) === 1;
      row.append(el("div", { className: "seg" }, ...[["Across", 0], ["Down", 90]].map(([t, a]) => {
        const b = el("button", { type: "button", textContent: t, className: (a === 90) === down ? "on" : "" });
        b.onclick = () => { live((q) => { q.angle = a; }); done(); };
        return b;
      })));
    }
  }
  row.append(swap);
  host.append(row);
}

// Palette groups (start and end index into PALETTES), and the last few palettes picked.
const PALETTE_GROUPS = [["Ancient world", 0, 12], ["World traditions", 12, 25], ["Textiles and florals", 25, US_PALETTE_START],
  ["American holidays and regions", US_PALETTE_START, DYE_PALETTE_START], ["Natural dyes (carpets)", DYE_PALETTE_START, PALETTES.length]];
const RECENT_KEY = "motifloom.recentPalettes";
function recentPalettes() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; }
}
function usePalette(n, cols) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([n, ...recentPalettes().filter((x) => x !== n)].slice(0, 6))); } catch { /* preference only */ }
  state.paletteName = n + " (historical)";
  mutate(() => { project.palette = withExtras(cols); }, true);
}

// Names the palette and flags colours that will not read well on the tile.
function paletteNote() {
  const issues = checkPalette(project.palette.slice(0, 4));
  $("paletteNote").textContent = [state.paletteName, ...issues].filter(Boolean).join(" ");
}

// A colour-theory palette for set 1, with matching colours for any extra sets in use.
function theoryPalette(opts = {}, sets = setsUsed()) {
  const g = generate(opts), extra = sets > 1 ? companions(g.colours, sets - 1) : [];
  state.paletteName = g.name;
  return [...g.colours, ...extra, ...project.palette.slice(4 + extra.length)];
}

function renderRelief() {
  const host = $("reliefControls");
  host.replaceChildren();
  slider(host, "Normal", project.normalStrength ?? 1, 0.1, 3, 0.05, (v) => { project.normalStrength = v; }, (v) => v.toFixed(2));
  const t = el("div", { className: "toggles" });
  t.style.margin = "4px 0 8px";
  toggle(t, "Carve lines in (invert relief)", !!project.invertRelief, (v) => { project.invertRelief = v; });
  host.append(t);
}

// ---- Material ---------------------------------------------------------------------

function pickList(host, label, options, value, onChange) {
  const id = "p" + Math.random().toString(36).slice(2, 8);
  const sel = el("select", { id });
  Object.entries(options).forEach(([v, t]) => sel.append(el("option", { value: v, textContent: t, selected: v === value })));
  sel.onchange = () => onChange(sel.value);
  host.append(el("div", { className: "field" }, el("label", { htmlFor: id, textContent: label }), sel));
}

// Small / Medium / Large tiles for the Layout and Material buttons. One setting for both panels,
// remembered in this browser.
const ICON_SIZES = [["s", "S", "Small icons"], ["m", "M", "Medium icons"], ["l", "L", "Large icons"]];
function wireIconSize() {
  let cur = "m";
  try { cur = localStorage.getItem("motifloom.iconSize") || "m"; } catch { /* preference only */ }
  const apply = (v) => {
    cur = v;
    document.body.classList.remove("icons-s", "icons-m", "icons-l");
    document.body.classList.add("icons-" + v);
    document.querySelectorAll(".iconsize button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
    try { localStorage.setItem("motifloom.iconSize", v); } catch { /* preference only */ }
  };
  for (const id of ["materialHead"]) {
    const seg = el("div", { className: "seg iconsize", title: "Icon size" });
    for (const [v, t, tip] of ICON_SIZES) {
      const b = el("button", { textContent: t, title: tip, ariaLabel: tip });
      b.dataset.v = v;
      b.onclick = () => apply(v);
      seg.append(b);
    }
    $(id).append(seg);
  }
  apply(cur);
}

function paletteIcon(pal) {
  const c = newCanvas(48, 48), x = c.getContext("2d");
  [[0, 0], [24, 0], [0, 24], [24, 24]].forEach(([px, py], i) => { x.fillStyle = pal[i]; x.fillRect(px, py, 24, 24); });
  return c.toDataURL();
}

function markPresets() {
  const cur = materialOf(project);
  $("presets").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.key === cur.preset));
  secNote("secMaterial", MATERIAL_PRESETS[cur.preset]?.label ?? (cur.preset?.startsWith("saved:") ? cur.preset.slice(6) : "Custom"));
  secTip("secMaterial", MATERIAL_PRESETS[cur.preset]?.hint
    ?? (cur.preset?.startsWith("saved:") ? `Team preset "${cur.preset.slice(6)}", stored in data/presets.json.` : "Custom material. Pick a preset to start again."));
  // Fur takes the pattern's colours hair by hair, which on a busy pattern streaks the coat.
  // Solid coat makes every zone the ground colour, so the fur is one even colour.
  const coat = $("coatRow");
  if (coat) {
    coat.hidden = !HAIRY.has(cur.ground?.type);
    $("solidCoat").onclick = () => mutate(() => { for (let q = 1; q < project.palette.length; q++) project.palette[q] = project.palette[0]; }, true);
  }
  const c = counts(cur), cm = cur.tileCm ?? 30, zones = Array.from({ length: 3 * setsUsed() }, (_, k) => zoneOf(cur, k));
  const usesCross = cur.ground.type === "aida" || zones.some((z) => z.type === "cross");
  const usesKnit = cur.ground.type === "knit" || zones.some((z) => z.type === "knit");
  $("scaleHint").textContent = usesKnit
    ? `${c.knit} stitches × ${c.knitRows} rows per tile: a gauge of ${((c.knit / cm) * 10).toFixed(0)} stitches and ${((c.knitRows / cm) * 10).toFixed(0)} rows per 10 cm at ${cm} cm`
    : usesCross
    ? `${c.cross} stitches across the tile: ${((c.cross / cm) * 2.54).toFixed(1)}-count Aida at ${cm} cm`
    : `${c.satin} satin threads and ${c.linen} weave threads across the tile: ${(c.satin / cm).toFixed(1)} and ${(c.linen / cm).toFixed(1)} per cm at ${cm} cm`;
  // The counts are reference, so they sit in a tooltip. Only a problem shows as text: stitches finer
  // than the export can draw (under about 3 pixels each).
  const hint = $("scaleHint");
  const sizeTip = $("sizeFold")?.querySelector(":scope > summary .info");
  if (sizeTip) sizeTip.dataset.tip = "Real-world size of one tile. Stitches keep their real size, so a bigger tile fits more of them. " + hint.textContent + ".";
  const A = +$("shape").value || 1, px = (+$("size").value || 2048) / A;
  const finest = Math.max(usesKnit ? c.knit : 0, usesCross ? c.cross : 0, c.satin, c.linen);
  hint.textContent = px / finest < 3
    ? `Too fine for a ${px} px export: stitches would be ${(px / finest).toFixed(1)} px wide and blur. Use a smaller tile, bigger stitches or a larger export.`
    : "";
  hint.classList.toggle("warn", !!hint.textContent);
  const n = $("sizeFold")?.querySelector(".n");
  if (n) n.textContent = `${(cur.scale ?? 1).toFixed(2)}× · ${cm} cm` + (hint.textContent ? " · too fine" : "");
}

function editMaterial(fn) {
  fn(project.material);
  project.material.preset = "custom";
  markPresets();
}

// A folding section that stays open or closed as you left it.
const foldState = {};
function foldBox(id, title, note = "") {
  const d = el("details", { className: "fold", id, open: !!foldState[id] });
  d.ontoggle = () => { foldState[id] = d.open; };
  d.append(el("summary", {}, el("span", { textContent: title }), el("span", { className: "n", textContent: note })));
  return d;
}

// What rugs are really made of: knotted, tufted, carved and flat-woven pile, long piles and
// sheepskins, chunky knit and crochet, leather, printed rugs and hides. On a rug only these show,
// unless "All materials" is switched on (or the rug already wears one of the others).
// Rug materials: woven, knotted, tufted, felted and printed. Grounds grown as hair strands (shag,
// curly locks, faux fur and the pelts) are left out: on a rug the strands hide the design.
const RUG_MATERIALS = new Set(["flat", "rug", "flatweave", "sculpted", "knit", "crochet", "leather", "printed",
  "soumak", "hooked", "shyrdak", "jute", "loop", "hilo", "viscose", "moss"]);
const forRugs = (k) => RUG_MATERIALS.has(k);
function renderMaterial() {
  project.material ??= presetMaterial("flat");
  const rugOnly = !!project.rug?.on && !state.allMaterials;
  const tiles = Object.entries(MATERIAL_PRESETS).filter(([k, p]) => !rugOnly || forRugs(k, p) || project.material.preset === k).map(([k, p]) => {
    const b = el("button", { className: "tile", title: `${p.label}: ${p.hint}${p.palette ? " Sets its natural colours too." : ""}` },
      el("img", { src: `icons/${k}.png`, alt: "" }), el("span", { textContent: p.label }));
    b.dataset.key = k;
    b.onclick = () => {
      const target = setsUsed() > 1 ? state.presetSet : "all";
      mutate(() => {
        project.material = applyPreset(project.material, k, target);
        ensureSets();
        // Lace is usually a border, so the first lace preset switches the trim edge on.
        if (["netlace", "guipure", "crochet"].includes(k) && project.trim === undefined && (target === "all" || target === "0"))
          project.trim = { ...TRIM_DEFAULTS, on: true };
        // An animal fur brings its natural colours, for the set it is applied to.
        if (p.palette) {
          const at = target === "all" ? 0 : 3 * +target;
          if (at === 0) project.palette[0] = p.palette[0];
          for (let q = 1; q < 4; q++) project.palette[at + q] = p.palette[q];
        }
      }, true);
      if (k !== "flat" && !glMode() && !state.sawMaterial) { state.sawMaterial = true; setMode("3d"); }
    };
    return b;
  });
  // Animal furs sit in their own group after the materials.
  const firstAnimal = tiles.findIndex((t) => MATERIAL_PRESETS[t.dataset.key]?.group === "animal");
  if (firstAnimal >= 0) tiles.splice(firstAnimal, 0, el("div", { className: "grouphead", textContent: project.rug?.on ? "Hides and furs" : "Animal furs" }));
  if (project.rug?.on) {
    // On a rug: a switch between rug materials and every material.
    const sw = el("div", { className: "matfilter seg" },
      ...[["Rug materials", false], ["All materials", true]].map(([t, all]) => {
        const b = el("button", { type: "button", textContent: t, className: !!state.allMaterials === all ? "on" : "" });
        b.onclick = () => { state.allMaterials = all; renderMaterial(); };
        return b;
      }));
    tiles.unshift(sw);
  }
  $("presets").replaceChildren(...tiles);
  for (const sp of state.presets) {
    const b = el("button", { className: "tile mine", title: "Team preset" + (sp.palette ? " (with colours)" : "") },
      el("img", { src: paletteIcon(sp.palette || project.palette), alt: "" }), el("span", { textContent: sp.name }));
    b.dataset.key = "saved:" + sp.name;
    const x = el("span", { className: "x", textContent: "✕", title: "Delete this preset" });
    x.onclick = async (e) => {
      e.stopPropagation();
      if (!confirm(`Delete the team preset "${sp.name}"?`)) return;
      state.presets = await (await fetch("/api/presets", { method: "POST", body: JSON.stringify({ name: sp.name, remove: true }) })).json();
      renderMaterial();
    };
    b.append(x);
    b.onclick = () => mutate(() => {
      const keep = project.material;
      project.material = { ...JSON.parse(JSON.stringify(sp.material)), preset: "saved:" + sp.name, strokes: keep.strokes };
      if (sp.palette) project.palette = withExtras(sp.palette);
      ensureSets();
    }, true);
    $("presets").append(b);
  }
  const save = el("button", { className: "tile add", title: "Save this material, and optionally its colours, as a team preset" },
    el("b", { textContent: "+" }), el("span", { textContent: "Save" }));
  save.onclick = async () => {
    const name = prompt("Name for this preset:", "");
    if (!name) return;
    const withColours = confirm("Save the current colours with it? OK saves them; Cancel saves the material only.");
    const { strokes, ...mat } = project.material;
    const res = await fetch("/api/presets", { method: "POST", body: JSON.stringify({ name, material: { ...mat, preset: "saved:" + name.trim() }, palette: withColours ? project.palette : null }) });
    const j = await res.json();
    if (!res.ok) { alert(j.error); return; }
    state.presets = j;
    project.material.preset = "saved:" + name.trim();
    renderMaterial();
    persist();
  };
  $("presets").append(save);
  const nSets = setsUsed(), target = $("presetTarget");
  target.hidden = nSets < 2;
  if (nSets > 1) {
    if (state.presetSet !== "all" && +state.presetSet >= nSets) state.presetSet = "all";
    const seg = el("div", { className: "seg" });
    for (const [v, t] of [["all", "All sets"], ...Array.from({ length: nSets }, (_, s) => [String(s), `Set ${s + 1}`])]) {
      const b = el("button", { textContent: t, className: state.presetSet === v ? "on" : "" });
      b.onclick = () => { state.presetSet = v; renderMaterial(); };
      seg.append(b);
    }
    target.replaceChildren(el("p", { className: "hint", textContent: "Presets apply to" }), seg);
  }
  const tabs = ["ground", ...ZONE_KEYS.slice(0, 3 * nSets)];
  if (!tabs.includes(state.zoneTab)) state.zoneTab = "ink";
  $("zoneTabs").classList.toggle("many", nSets > 1);
  $("zoneTabs").replaceChildren(...tabs.map((k) => {
    const b = el("button", { textContent: k === "ground" ? "Ground" : ZONE_LABELS[ZONE_KEYS.indexOf(k)], className: k === state.zoneTab ? "on" : "" });
    b.dataset.zone = k;
    b.onclick = () => { state.zoneTab = k; $("zoneTabs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); renderZoneControls(); };
    return b;
  }));
  renderZoneControls();
  secTip("secZones", "What each part of the design is made of: the Ground cloth, then each colour (Ink, Fill A, Fill B). Pick a tab, then its stitch or material.");
  secTip("secFinish", "How big one tile is in real life, how worn it looks, and which way threads and fur lie.");
  const g = $("materialGlobal");
  g.replaceChildren();
  const mat = project.material;
  const box = foldBox("sizeFold", "Stitch and tile size");
  slider(box, "Stitch size", mat.scale ?? 1, 0.7, 2.5, 0.05, (v) => editMaterial((m) => { m.scale = v; }), (v) => v.toFixed(2) + "×");
  slider(box, "Tile size", mat.tileCm ?? 30, 5, 400, 1, (v) => { project.material.tileCm = v; markPresets(); }, (v) => v + " cm");
  hintTip(box, "Real-world size of one tile. Stitches keep their real size, so a bigger tile fits more of them.");
  g.append(box);
  renderWear();
  renderBrush();
  markPresets();
}

// ---- Stitch direction brush ------------------------------------------------------

function renderBrush() {
  let host = $("brushControls");
  host.replaceChildren();
  const n = project.material.strokes?.length || 0;
  const clear = el("button", { className: "ghost small", textContent: "Clear strokes", disabled: !n });
  clear.onclick = () => mutate(() => { project.material.strokes = []; }, true);
  const box = foldBox("brushFold", "Stitch and fur direction", n ? `${n} stroke${n > 1 ? "s" : ""}` : (state.brush ? "painting" : ""));
  host.append(box);
  host = box;
  const t = el("div", { className: "toggles" });
  const input = el("input", { type: "checkbox", checked: state.brush });
  input.onchange = () => { state.brush = input.checked; if (state.brush && !brushView()) setMode("lit"); else paintView(); };
  t.append(el("label", { className: "check" }, input, " Paint direction (Lit or 3D view)"));
  host.append(t);
  // What the brush paints: the way the fur lies, or (on the 3D model) how long and how thick it is.
  const what = el("div", { className: "seg" });
  for (const [k, label] of [[null, "Direction"], ["len", "Length"], ["dens", "Density"]]) {
    const b = el("button", { className: state.groom === k ? "on" : "", textContent: label });
    b.onclick = () => {
      state.groom = k; state.brushEdit = false; state.selStroke = -1;
      if (!state.brush) state.brush = true;
      if (k && state.mode !== "3d") setMode("3d"); else if (!brushView()) setMode("lit");
      renderBrush(); drawBrush();
    };
    what.append(b);
  }
  host.append(el("div", { className: "toggles" }, what));
  if (state.groom) { renderGroom(host); return; }
  // Draw adds strokes; Edit picks one to reshape, move, reverse or delete.
  const strokes = project.material.strokes || [];
  if (state.selStroke >= strokes.length) state.selStroke = -1;
  const sel = state.brushEdit ? strokes[state.selStroke] : null;
  const modes = el("div", { className: "seg" });
  for (const [k, label] of [[false, "Draw"], [true, "Edit"]]) {
    const b = el("button", { className: state.brushEdit === k ? "on" : "", textContent: label });
    b.onclick = () => {
      state.brushEdit = k; state.selStroke = -1;
      if (!state.brush) { state.brush = true; if (!brushView()) setMode("lit"); }
      renderBrush(); drawBrush();
    };
    modes.append(b);
  }
  // Hide curves: the overlay stays live for drawing and editing, but only the stroke being drawn,
  // dragged or selected shows, so the fur can be judged without the guides on top. H toggles it.
  const hide = el("label", { className: "check" }, el("input", { type: "checkbox", checked: state.brushHide, onchange: (e) => { state.brushHide = e.target.checked; drawBrush(); } }), " Hide curves (H)");
  host.append(el("div", { className: "toggles" }, modes, hide));
  // With a stroke selected, the sliders change that stroke; otherwise they set the next one.
  const tweak = (fn) => { pushHistory(); fn(sel); persist(); renderBrush(); drawBrush(); schedule(); };
  slider(host, "Brush", sel ? sel.r : state.brushSize, 0.01, 0.15, 0.005, (v) => { if (sel) { sel.r = v; drawBrush(); schedule(); persist(); } else state.brushSize = v; }, (v) => Math.round(v * 100) + "%");
  slider(host, "Fade", sel ? sel.soft ?? 0.6 : state.brushSoft, 0, 1, 0.05, (v) => { if (sel) { sel.soft = v; drawBrush(); schedule(); persist(); } else state.brushSoft = v; }, (v) => Math.round(v * 100) + "%");
  let hint;
  if (state.brushEdit) hint = sel
    ? "Drag a handle to bend the curve (nearby points follow smoothly), or drag the line to move the whole stroke. Brush and Fade now change this stroke. Delete removes it."
    : "Click a stroke to select it.";
  else hint = (state.mode === "3d" ? "In 3D, drag on the model to paint; Alt-drag or right-drag turns it. " : "") + (n
    ? `${n} stroke${n > 1 ? "s" : ""}. Threads follow the strokes for satin, crewel wool and couched gold; fur and shag lie the way you drew them. Switch to Edit to reshape one.`
    : "Drag along the way the threads should run (satin, crewel wool, couched gold), or comb fur and shag: they lie the way you drag, so you can paint partings and swirls.");
  tipOn(host.querySelector(":scope > summary"), hint);
  const row = el("div", { className: "btnrow" });
  if (sel) {
    const rev = el("button", { className: "ghost small", textContent: "Reverse direction" });
    rev.onclick = () => tweak((st) => { const q = []; for (let k = st.p.length - 2; k >= 0; k -= 2) q.push(st.p[k], st.p[k + 1]); st.p = q; });
    const del = el("button", { className: "ghost small", textContent: "Delete stroke" });
    del.onclick = () => deleteSelStroke();
    row.append(rev, del);
  }
  row.append(clear);
  host.append(row);
}

// Length and Density: painted on the 3D model itself (each model has its own paint layout), so
// paws, face and ears can differ from the body. They shape the 3D preview's fur.
function renderGroom(host) {
  const shape = state.viewer?.view.shape || "cloth", list = project.material.groom?.[shape] || [];
  const len = state.groom === "len";
  slider(host, len ? "Length" : "Density", len ? state.groomLen : state.groomDens, 0, len ? 2 : 1, 0.05,
    (v) => { if (len) state.groomLen = v; else state.groomDens = v; }, (v) => (len ? v.toFixed(2) + "×" : Math.round(v * 100) + "%"));
  slider(host, "Brush", state.brushSize, 0.01, 0.15, 0.005, (v) => { state.brushSize = v; }, (v) => Math.round(v * 100) + "%");
  slider(host, "Fade", state.brushSoft, 0, 1, 0.05, (v) => { state.brushSoft = v; }, (v) => Math.round(v * 100) + "%");
  const fur = HAIRY.has(project.material.ground?.type);
  tipOn(host.querySelector(":scope > summary"), (fur ? "" : "Pick a fur or shag material to see this. ")
    + (len
      ? "Drag on the model to set how long the fur is there: below 1× shorter (paws, face, inner ears), above 1× longer. Alt-drag or right-drag turns the model."
      : "Drag on the model to thin the fur there: 100% is the full coat, lower keeps fewer strands. Alt-drag or right-drag turns the model.")
    + ` Painted on this model (${shape}) only; it shapes the 3D preview.`);
  const clear = el("button", { className: "ghost small", textContent: `Clear ${len ? "length" : "density"} on this model`, disabled: !list.some((g) => g.k === state.groom) });
  clear.onclick = () => mutate(() => { project.material.groom[shape] = list.filter((g) => g.k !== state.groom); }, true);
  host.append(el("div", { className: "btnrow" }, clear));
}

// The grooming paint layout for the current model: R = length / 2, G = density. Redrawn only when
// the strokes or the model change.
let groomCanvas = null, groomKey = "";
function applyGroom() {
  const v = state.viewer;
  if (!v) return;
  const shape = v.view.shape, list = project.material.groom?.[shape] || [];
  const key = shape + JSON.stringify(list);
  if (key === groomKey) return;
  groomKey = key;
  if (!list.length) { v.setGroom(null); return; }
  const S = 512;
  const mk = () => Object.assign(document.createElement("canvas"), { width: S, height: S });
  groomCanvas = groomCanvas || { L: mk(), D: mk(), out: mk() };
  const paint = (cv, k, base, enc) => {
    const x = cv.getContext("2d", { willReadFrequently: true });
    x.globalAlpha = 1; x.fillStyle = `rgb(${base},${base},${base})`; x.fillRect(0, 0, S, S);
    x.lineCap = x.lineJoin = "round";
    for (const g of list) {
      if (g.k !== k) continue;
      const c = Math.round(enc(g.v)), R = g.r * S, core = 1 - Math.max(0.05, Math.min(1, g.soft ?? 0.6));
      x.beginPath();
      for (let i = 0; i < g.p.length; i += 2) {
        const px = g.p[i] * S, py = g.p[i + 1] * S;
        // A jump (across a part's wrap-round) starts a new piece.
        const jump = i && Math.hypot(g.p[i] - g.p[i - 2], g.p[i + 1] - g.p[i - 1]) > 0.12;
        if (i && !jump) x.lineTo(px, py); else { x.moveTo(px, py); x.lineTo(px + 0.01, py); }
      }
      x.strokeStyle = `rgb(${c},${c},${c})`;
      for (let q = 0; q < 8; q++) { x.globalAlpha = 0.3; x.lineWidth = 2 * R * (core + (1 - core) * (1 - q / 8)); x.stroke(); }
    }
    x.globalAlpha = 1;
    return x.getImageData(0, 0, S, S).data;
  };
  const L = paint(groomCanvas.L, "len", 128, (val) => (val / 2) * 255), D = paint(groomCanvas.D, "dens", 255, (val) => val * 255);
  const ox = groomCanvas.out.getContext("2d"), img = ox.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { img.data[i * 4] = L[i * 4]; img.data[i * 4 + 1] = D[i * 4]; img.data[i * 4 + 3] = 255; }
  ox.putImageData(img, 0, 0);
  let max = 1;
  for (const g of list) if (g.k === "len") max = Math.max(max, g.v);
  v.setGroom(groomCanvas.out, max);
}

function deleteSelStroke() {
  const strokes = project.material.strokes || [];
  if (!state.brushEdit || !strokes[state.selStroke]) return;
  pushHistory();
  strokes.splice(state.selStroke, 1);
  state.selStroke = -1;
  persist(); renderBrush(); drawBrush(); schedule();
}

// Handle positions along a stroke (point indices): evenly spaced by length, about ten at most and
// never closer than 0.07 tile, always including both ends. step is the average gap in points.
function strokeHandles(st) {
  const p = st.p, n = p.length / 2, seg = [0];
  for (let k = 1; k < n; k++) seg.push(seg[k - 1] + Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]));
  const total = seg[n - 1], gap = Math.max(0.07, total / 10), idx = [0];
  for (let k = 1; k < n - 1; k++) if (seg[k] - seg[idx[idx.length - 1]] >= gap && total - seg[k] >= gap * 0.6) idx.push(k);
  if (n > 1) idx.push(n - 1);
  return { idx, step: Math.max(1, (n - 1) / Math.max(1, idx.length - 1)) };
}

// The brush works in the Lit view (strokes on a flat overlay) and in 3D (strokes painted on the model).
const brushView = () => state.mode === "lit" || state.mode === "3d";
const frac = (x) => ((x % 1) + 1) % 1;
let overCanvas = null;

function drawBrush() {
  const ov = $("brushLayer"), gl = $("gl");
  const on = state.brush && brushView() && !gl.hidden && !!state.viewer;
  const flatOn = on && state.mode === "lit", modelOn = on && state.mode === "3d";
  ov.hidden = !flatOn;
  if (state.viewer) state.viewer.view.brush = on;
  if (modelOn) {
    // One tile of strokes on a canvas, laid over the model as a texture.
    const S = 1024;
    overCanvas = overCanvas || Object.assign(document.createElement("canvas"), { width: S, height: S });
    const x = overCanvas.getContext("2d");
    x.clearRect(0, 0, S, S);
    if (!state.groom) paintStrokes(x, S, -1, 1);
    state.viewer.setOverlay(overCanvas);
    state.viewer.render();
    return;
  }
  if (state.viewer) state.viewer.setOverlay(null);
  if (!flatOn) return;
  Object.assign(ov.style, { left: gl.offsetLeft + "px", top: gl.offsetTop + "px", width: gl.style.width, height: gl.style.height });
  if (ov.width !== gl.width) { ov.width = gl.width; ov.height = gl.height; }
  // A rug or patch shows the design once and does not tile, so strokes are drawn once too.
  const one = isDecal(), rep = one ? 1 : state.repeat;
  const x = ov.getContext("2d");
  x.clearRect(0, 0, ov.width, ov.height);
  paintStrokes(x, ov.width / rep, one ? 0 : -1, one ? 0 : rep);
}

// Draws every stroke onto x with tiles of `tile` pixels, copies lo..hi in each direction.
function paintStrokes(x, tile, lo, hi) {
  x.lineCap = x.lineJoin = "round";
  (project.material.strokes || []).forEach((st, si) => {
    if (state.brushHide && si !== state.brushBusy && !(state.brushEdit && si === state.selStroke)) return;
    const picked = state.brushEdit && si === state.selStroke, dim = state.brushEdit && !picked;
    for (let j = lo; j <= hi; j++) for (let i = lo; i <= hi; i++) {
      x.globalAlpha = dim ? 0.45 : 1;
      x.beginPath();
      for (let k = 0; k < st.p.length; k += 2) {
        const px = (frac(st.p[k]) + i) * tile, py = (frac(st.p[k + 1]) + j) * tile;
        const jump = k && (Math.abs(frac(st.p[k]) - frac(st.p[k - 2])) > 0.5 || Math.abs(frac(st.p[k + 1]) - frac(st.p[k - 1])) > 0.5);
        k && !jump ? x.lineTo(px, py) : x.moveTo(px, py);
      }
      // Influence: full across the core, fading out to the brush edge, as the bake applies it.
      const soft = st.soft ?? 0.6, core = 1 - Math.max(0.05, Math.min(1, soft)), R = st.r * tile;
      for (let q = 0; q < 8; q++) {
        x.strokeStyle = "rgba(70,200,110,0.045)"; x.lineWidth = 2 * R * (core + (1 - core) * (1 - q / 8)); x.stroke();
      }
      x.strokeStyle = "rgba(70,200,110,0.08)"; x.lineWidth = 2 * R * core; core > 0.02 && x.stroke();
      x.strokeStyle = picked ? "#ffffff" : "rgba(120,240,150,0.95)"; x.lineWidth = Math.max(picked ? 2.5 : 1.5, tile * (picked ? 0.006 : 0.004)); x.stroke();
      strokeArrows(x, st.p, i, j, tile);
      if (picked) {
        const hr = Math.max(5, tile * 0.011);
        for (const k of strokeHandles(st).idx) {
          x.beginPath();
          x.arc((frac(st.p[2 * k]) + i) * tile, (frac(st.p[2 * k + 1]) + j) * tile, hr, 0, 2 * Math.PI);
          x.fillStyle = "#ffffff"; x.fill();
          x.strokeStyle = "rgb(40,150,70)"; x.lineWidth = 2; x.stroke();
        }
      }
    }
  });
  x.globalAlpha = 1;
}

// Chevrons along a stroke and a head at its end, pointing the way it was drawn.
function strokeArrows(x, p, i, j, tile) {
  const pts = [];
  for (let k = 0; k < p.length; k += 2) pts.push([(frac(p[k]) + i) * tile, (frac(p[k + 1]) + j) * tile]);
  const gap = Math.max(90, tile * 0.3), size = Math.max(6, tile * 0.014); // sparse: the end head shows the way; one mid chevron per long run
  const head = (px, py, a, s) => {
    x.beginPath();
    x.moveTo(px - s * Math.cos(a - 0.5), py - s * Math.sin(a - 0.5));
    x.lineTo(px, py);
    x.lineTo(px - s * Math.cos(a + 0.5), py - s * Math.sin(a + 0.5));
    x.stroke();
  };
  x.strokeStyle = "rgba(225,255,230,0.95)"; x.lineWidth = Math.max(1.5, tile * 0.004);
  // Mid-stroke chevrons only on long strokes, and never close to the end head.
  let total = 0;
  for (let k = 1; k < pts.length; k++) { const L = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); if (L <= tile * 0.5) total += L; }
  let run = gap, done = 0;
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k], L = Math.hypot(bx - ax, by - ay);
    if (L > tile * 0.5) { run = gap; continue; }   // wrapped across the tile edge
    const a = Math.atan2(by - ay, bx - ax);
    while (run <= L) {
      if (done + run < total - gap * 0.6) { const t = run / L; head(ax + t * (bx - ax), ay + t * (by - ay), a, size); }
      run += gap;
    }
    run -= L; done += L;
  }
  const n = pts.length;
  if (n > 1) {
    const [ax, ay] = pts[Math.max(0, n - 3)], [bx, by] = pts[n - 1];
    if (Math.hypot(bx - ax, by - ay) < tile * 0.5) head(bx, by, Math.atan2(by - ay, bx - ax), size * 1.8);
  }
}

function wireBrush() {
  const ov = $("brushLayer"), glc = $("gl");
  let cur = null, drag = null;
  const model = () => state.mode === "3d";
  const rep = () => (model() || isDecal() ? 1 : state.repeat);
  // Tile coordinates under the pointer. In the Lit view, from where it is on the flat view; in 3D,
  // read off the model, then moved by whole tiles to sit next to ref so a stroke crossing a tile
  // edge stays continuous. Null off the model.
  const uv = (e, ref) => {
    if (model()) {
      const hit = state.viewer.pick(e.clientX, e.clientY);
      if (!hit) return null;
      return ref ? [hit[0] + Math.round(ref[0] - hit[0]), hit[1] + Math.round(ref[1] - hit[1])] : hit;
    }
    const r = glc.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * rep(), ((e.clientY - r.top) / r.height) * rep()];
  };
  // Distance from (u, v) to stroke point k, over every shown copy of the tile.
  const dist = (st, k, u, v) => {
    const one = !model() && isDecal(), lo = one ? 0 : -1, hi = one ? 0 : rep(), bu = frac(st.p[2 * k]), bv = frac(st.p[2 * k + 1]);
    let d = Infinity;
    for (let j = lo; j <= hi; j++) for (let i = lo; i <= hi; i++) d = Math.min(d, Math.hypot(u - bu - i, v - bv - j));
    return d;
  };
  const near = (st, u, v) => { let d = Infinity; for (let k = 0; k < st.p.length / 2; k++) d = Math.min(d, dist(st, k, u, v)); return d; };
  let gcur = null;
  const down = (e, target) => {
    if (state.groom && model()) {
      const at = state.viewer.pick(e.clientX, e.clientY, true);
      if (!at) return;
      try { target.setPointerCapture(e.pointerId); } catch {}
      pushHistory();
      const shape = state.viewer.view.shape;
      project.material.groom = project.material.groom || {};
      gcur = { k: state.groom, v: state.groom === "len" ? state.groomLen : state.groomDens, r: state.brushSize, soft: state.brushSoft, p: at.map((q) => +q.toFixed(4)) };
      project.material.groom[shape] = [...(project.material.groom[shape] || []), gcur];
      applyGroom(); state.viewer.render();
      return;
    }
    const at = uv(e);
    if (!at) return;
    try { target.setPointerCapture(e.pointerId); } catch {}
    const [u, v] = at;
    if (state.brushEdit) {
      const strokes = project.material.strokes || [], sel = strokes[state.selStroke];
      // Pick distance: a fixed share of the view, so it feels the same at any repeat.
      const pick = model() ? 0.03 : 0.025 * rep();
      if (sel) {
        const { idx, step } = strokeHandles(sel);
        let h = -1, hd = Infinity;
        for (const k of idx) { const d = dist(sel, k, u, v); if (d < hd) { hd = d; h = k; } }
        if (hd < pick) { pushHistory(); state.brushBusy = state.selStroke; drag = { st: sel, k: h, span: step * 1.6, last: [u, v] }; return; }
        if (near(sel, u, v) < pick) { pushHistory(); state.brushBusy = state.selStroke; drag = { st: sel, k: -1, last: [u, v] }; return; }
      }
      let si = -1, sd = pick;
      strokes.forEach((st, k) => { const d = near(st, u, v); if (d < sd) { sd = d; si = k; } });
      state.selStroke = si;
      renderBrush(); drawBrush();
      return;
    }
    pushHistory();
    cur = { p: [u, v], r: state.brushSize, soft: state.brushSoft };
    project.material.strokes = [...(project.material.strokes || []), cur];
    state.brushBusy = project.material.strokes.length - 1;
  };
  const move = (e) => {
    if (gcur) {
      const at = state.viewer.pick(e.clientX, e.clientY, true);
      if (!at) return;
      const p = gcur.p;
      if (Math.hypot(at[0] - p[p.length - 2], at[1] - p[p.length - 1]) < 0.004) return;
      p.push(+at[0].toFixed(4), +at[1].toFixed(4));
      applyGroom(); state.viewer.render();
      return;
    }
    if (drag) {
      const at = uv(e, drag.last);
      if (!at) return;
      const [u, v] = at, du = u - drag.last[0], dv = v - drag.last[1], p = drag.st.p;
      drag.last = [u, v];
      for (let k = 0; k < p.length / 2; k++) {
        let w = 1;
        if (drag.k >= 0) {
          // Points near the handle follow it, fading smoothly to none a little past the next handles.
          const t = Math.abs(k - drag.k) / drag.span;
          if (t >= 1) continue;
          w = 1 - t * t * (3 - 2 * t);
        }
        p[2 * k] += du * w; p[2 * k + 1] += dv * w;
      }
      drawBrush();
      return;
    }
    if (!cur) return;
    const p = cur.p, at = uv(e, [p[p.length - 2], p[p.length - 1]]);
    if (!at) return;
    const [u, v] = at;
    if (Math.hypot(u - p[p.length - 2], v - p[p.length - 1]) < 0.008) return;
    p.push(u, v);
    drawBrush();
  };
  const up = () => {
    if (gcur) { gcur = null; persist(); renderBrush(); return; }
    if (drag) {
      const p = drag.st.p;
      for (let k = 0; k < p.length; k++) p[k] = +p[k].toFixed(4);
      drag = null; state.brushBusy = -1;
      persist(); schedule(); drawBrush();
      return;
    }
    if (!cur) return;
    // Keep tile coordinates small; the bake wraps them.
    const ox = Math.floor(cur.p[0]), oy = Math.floor(cur.p[1]);
    for (let k = 0; k < cur.p.length; k += 2) { cur.p[k] = +(cur.p[k] - ox).toFixed(4); cur.p[k + 1] = +(cur.p[k + 1] - oy).toFixed(4); }
    if (cur.p.length < 4) project.material.strokes.pop();
    cur = null; state.brushBusy = -1;
    persist();
    renderBrush(); drawBrush();
    schedule();
  };
  // Lit view: the flat overlay takes the pointer.
  ov.onpointerdown = (e) => down(e, ov);
  ov.onpointermove = move;
  ov.onpointerup = ov.onpointercancel = up;
  // 3D: a plain left drag on the model paints; Alt-drag and right-drag still turn the model.
  glc.addEventListener("pointerdown", (e) => { if (state.brush && model() && e.button === 0 && !e.altKey) down(e, glc); });
  glc.addEventListener("pointermove", (e) => { if (model() && (cur || drag || gcur)) move(e); });
  glc.addEventListener("pointerup", () => { if (model()) up(); });
  glc.addEventListener("pointercancel", () => { if (model()) up(); });
  // Lit and 3D: hovering outlines the part of the rug under the pointer, as in the flat view.
  let hovQ = null;
  glc.addEventListener("pointermove", (e) => {
    if (e.buttons || state.brush || state.groom || !rugPickable() || hovQ) return;
    hovQ = requestAnimationFrame(() => {
      hovQ = null;
      const at = state.viewer?.pick(e.clientX, e.clientY);
      const hit = at ? rugHit({ x: frac(at[0]) * RN, y: frac(at[1]) * RN, tol: 0 }) : null;
      glc.style.cursor = hit ? "pointer" : "";
      glc.title = hit ? partTip(hit) : "";
      const key = hit ? String(hit.i) : "";
      if (key === (state.glHoverKey || "")) return;
      state.glHoverKey = key; state.glHover = hit;
      glHighlight(true);
    });
  });
  glc.addEventListener("pointerleave", () => {
    if (!state.glHover) return;
    state.glHover = null; state.glHoverKey = ""; glc.style.cursor = ""; glHighlight(true);
  });
  // A click (not a drag) on the rug picks the part under it, as in the flat view.
  let press = null;
  glc.addEventListener("pointerdown", (e) => { press = e.button === 0 && !e.shiftKey && !state.brush && !state.groom && rugPickable() ? [e.clientX, e.clientY] : null; });
  glc.addEventListener("pointerup", (e) => {
    if (!press || Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 4) { press = null; return; }
    press = null;
    const at = state.viewer?.pick(e.clientX, e.clientY);
    const hit = at && rugHit({ x: frac(at[0]) * RN, y: frac(at[1]) * RN, tol: 0 });
    if (!hit) { $("pickHint").hidden = true; glHighlight(true); return; }
    if (hit.i !== state.activeLayer) { state.activeLayer = hit.i; renderPanels(); }
    showPick(hit.i);
    glHighlight(true);
  });
  // H shows or hides the curves while the brush is on.
  window.addEventListener("keydown", (e) => {
    if ((e.key === "h" || e.key === "H") && !e.ctrlKey && !e.metaKey && !e.altKey && state.brush
      && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) {
      state.brushHide = !state.brushHide; renderBrush(); drawBrush();
    }
  });
  // Delete or Backspace removes the selected stroke (not while typing in a field).
  window.addEventListener("keydown", (e) => {
    if ((e.key === "Delete" || e.key === "Backspace") && state.brushEdit && state.selStroke >= 0 && state.brush
      && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) {
      e.preventDefault(); deleteSelStroke();
    }
  });
}

const WEAR = [["fuzz", "Fuzz"], ["matted", "Matting"], ["dirt", "Dirt"], ["fade", "Fade"], ["fray", "Fraying"], ["pilling", "Pilling"], ["tarnish", "Tarnish"], ["variation", "Variation"]];
function renderWear() {
  let host = $("wearControls");
  host.replaceChildren();
  const w = project.material.wear || {};
  const again = el("button", { className: "ghost small", textContent: "New wear pattern", title: "Same amounts, different placement" });
  again.onclick = () => mutate(() => { project.material.wear = { ...w, seed: ((w.seed ?? 1) % 997) + 1 }; });
  const used = WEAR.filter(([k]) => (k === "fuzz" ? 0 : w[k] ?? 0) > 0).map(([, t]) => t.toLowerCase());
  const box = foldBox("wearFold", "Wear", used.length ? used.join(", ") : "");
  host.append(box);
  host = box;
  const hasMetal = ZONE_KEYS.slice(0, 3 * setsUsed()).some((k, i) => ["couched", "wire"].includes(zoneOf(project.material, i).type)) || project.material.ground.type === "metal";
  for (const [key, label] of WEAR) {
    if (key === "tarnish" && !hasMetal) continue;
    // Matting presses fur flat in patches and clumps it, as where it has been sat on or slept on.
    if (key === "matted" && !HAIRY.has(project.material.ground.type)) continue;
    slider(host, label, key === "fuzz" ? fuzzOf(project.material) : w[key] ?? 0, 0, 1, 0.01, (v) => { project.material.wear = { ...(project.material.wear || {}), [key]: v }; },
      (v) => Math.round(v * 100) + "%");
  }
  host.append(el("div", { className: "btnrow" }, again));
}

function renderZoneControls() {
  const host = $("zoneControls");
  host.replaceChildren();
  const key = state.zoneTab;
  if (key !== "ground" && !project.material[key]) project.material[key] = clone(zoneOf(project.material, ZONE_KEYS.indexOf(key)));
  const z = project.material[key];
  const restructure = (fn) => { mutate(() => editMaterial(fn)); renderZoneControls(); };
  if (key === "ground") {
    pickList(host, "Cloth", GROUND_TYPES, z.type, (v) => restructure((m) => { m.ground.type = v; }));
    if (z.type === "glaze")
      slider(host, "Tiles", z.tiles ?? 2, 1, 6, 1, (v) => editMaterial((m) => { m.ground.tiles = v; }), (v) => `${v} × ${v}`);
    const hairy = HAIRY.has(z.type);
    if (hairy) {
      // Comb: the way the strands lie, as an angle on the tile (90° is straight down).
      slider(host, "Comb", z.angle ?? 90, -180, 180, 5, (v) => editMaterial((m) => { m.ground.angle = v; }), (v) => v + "°");
      slider(host, z.type === "curly" ? "Crimp" : "Curl", z.curl ?? (z.type === "shag" ? 0.75 : z.type === "curly" ? 0.8 : 0.3), 0, 1, 0.01, (v) => editMaterial((m) => { m.ground.curl = v; }), (v) => Math.round(v * 100) + "%");
      if (z.type === "fur")
        slider(host, "Guard hairs", z.guard ?? 0.4, 0, 1, 0.01, (v) => editMaterial((m) => { m.ground.guard = v; }), (v) => Math.round(v * 100) + "%");
      // Thickness at the root, and how far each strand narrows toward its tip.
      slider(host, z.type === "curly" ? "Fibre thickness" : "Root thickness", z.thick ?? 1, 0.3, 3, 0.05, (v) => editMaterial((m) => { m.ground.thick = v; }), (v) => v.toFixed(2) + "×");
      if (z.type === "curly")
        slider(host, "Wispy ends", 1 - (z.tipWidth ?? 0.3), 0, 0.95, 0.01, (v) => editMaterial((m) => { m.ground.tipWidth = 1 - v; }), (v) => Math.round(v * 100) + "%");
      else
        slider(host, "Tip thickness", z.tipWidth ?? (z.type === "shag" ? 1 : 0.4), 0.05, 1, 0.01, (v) => editMaterial((m) => { m.ground.tipWidth = v; }), (v) => Math.round(v * 100) + "% of root");
      // Tips: the ends of the strands frost toward one colour, as in silver fox or tipped plush.
      slider(host, "Tips", z.tip ?? 0, 0, 1, 0.01, (v) => editMaterial((m) => { m.ground.tip = v; }), (v) => Math.round(v * 100) + "%");
      const tid = "tc" + Math.random().toString(36).slice(2, 7);
      const tc = el("input", { type: "color", id: tid, value: z.tipColour || "#f2eee4", title: "Tip colour" });
      tc.oninput = () => { pushHistory(); editMaterial((m) => { m.ground.tipColour = tc.value; }); schedule(); persist(); };
      host.append(el("div", { className: "field" }, el("label", { htmlFor: tid, textContent: "Tip colour" }), tc));
    }
    if (z.type === "velvet")
      slider(host, "Crush", z.curl ?? 0.3, 0, 1, 0.01, (v) => editMaterial((m) => { m.ground.curl = v; }), (v) => Math.round(v * 100) + "%");
    const densityLabel = { pile: "Tufts", mosaic: "Tesserae", leather: "Grain", wood: "Rings", tulle: "Mesh", bars: "Mesh", fur: "Hairs", shag: "Strands", curly: "Locks", velvet: "Swirls",
      soumak: "Wraps", hooked: "Loops", jute: "Weave", loop: "Loops", hilo: "Tufts", moss: "Sprigs" }[z.type];
    if (densityLabel)
      slider(host, densityLabel, z.density ?? 1, 0.5, 1.8, 0.05, (v) => editMaterial((m) => { m.ground.density = v; }), (v) => v.toFixed(2) + "×");
    if (["linen", "twill", "tweed"].includes(z.type))
      slider(host, "Threads", z.density ?? 1, 0.5, 1.8, 0.05, (v) => editMaterial((m) => { m.ground.density = v; }), (v) => v.toFixed(2) + "×");
    if (!["smooth", "enamel", "glaze", "metal"].includes(z.type))
      slider(host, z.type === "mosaic" ? "Grout" : hairy ? "Length" : "Depth", z.puff ?? 0.5, 0, 1, 0.01, (v) => editMaterial((m) => { m.ground.puff = v; }), (v) => Math.round(v * 100) + "%");
    if (["linen", "twill", "aida", "wood", "metal", "tulle", "bars", "fur", "shag", "curly", "velvet", "jute"].includes(z.type) || (z.type === "pile" && z.silk))
      slider(host, z.type === "wood" ? "Varnish" : z.type === "metal" ? "Polish" : "Sheen", z.sheen ?? 0.1, 0, 1, 0.01, (v) => editMaterial((m) => { m.ground.sheen = v; }), (v) => Math.round(v * 100) + "%");
    return;
  }
  pickList(host, "Stitch", ZONE_TYPES, z.type, (v) => restructure((m) => { m[key].type = v; }));
  const pct = (v) => Math.round(v * 100) + "%";
  const puffLabel = z.type === "raised" ? "Depth" : z.type === "felt" ? "Thickness" : z.type === "pile" ? "Pile height"
    : HAIRY.has(z.type) ? "Length" : "Padding";
  for (const c of ZONE_CONTROLS[z.type] || []) {
    if (c === "angle") slider(host, "Angle", z.angle ?? 45, -90, 90, 5, (v) => editMaterial((m) => { m[key].angle = v; }), (v) => v + "°");
    if (c === "density") slider(host, "Density", z.density ?? 1, 0.6, 1.6, 0.05, (v) => editMaterial((m) => { m[key].density = v; }), (v) => v.toFixed(2) + "×");
    if (c === "puff") slider(host, puffLabel, z.puff ?? 0.6, 0, 1, 0.01, (v) => editMaterial((m) => { m[key].puff = v; }), pct);
    if (c === "sheen") slider(host, "Sheen", z.sheen ?? 0.7, 0, 1, 0.01, (v) => editMaterial((m) => { m[key].sheen = v; }), pct);
  }
  if (["pile", "fur", "shag", "curly"].includes(z.type))
    hintTip(host, z.type === "pile"
      ? "Tufts here take this zone's colour. Lower the pile height to carve it in, raise it to stand it up."
      : "Strands rooted here take this zone's colour, and grow longer or shorter by Length. Needs a Faux fur, Shag or Curly locks ground.");
  if (z.type === "print" || z.type === "none")
    hintTip(host, z.type === "print" ? "Dyed into the ground cloth, so it takes the ground's weave." : "This zone shows the ground cloth instead.");
}

// Rebuilding 2,715 cards on every click is what made clicks slow; normally only the
// highlight needs to move. The full list is rebuilt when the filter or catalogue changes.
function markLibrary() {
  const lib = $("library");
  if (!lib.firstChild) { renderLibrary(); return; }
  const active = baseId(project.layers[state.activeLayer]?.id || "");
  lib.querySelector(".card.on")?.classList.remove("on");
  if (active) lib.querySelector(`.card[data-id="${CSS.escape(active)}"]`)?.classList.add("on");
}

function renderPanels() {
  renderMake();
  markLibrary();
  renderTrim();
  renderLayers();
  renderReal();
  renderColour();
  renderMaterial();
  renderRelief();
  $("name").value = project.name;
  $("engine").value = project.normalFormat;
}

// ---- Generators -------------------------------------------------------------------

// Which parts Randomize leaves alone, remembered per browser.
const KEEP_KEY = "motifloom.keep";
function keeps() {
  return new Set([...document.querySelectorAll("#keep input:checked")].map((i) => i.value));
}
function wireMenus() {
  document.addEventListener("click", (e) => {
    for (const d of document.querySelectorAll("details.menu[open]")) if (!d.contains(e.target)) d.open = false;
  });
}

const TAB_KEY = "motifloom.panelTab";
function wirePanelTabs() {
  let cur = "design";
  try { cur = localStorage.getItem(TAB_KEY) || "design"; } catch { /* preference only */ }
  const show = (t) => {
    document.querySelectorAll("#panelTabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    document.querySelectorAll(".right > section[data-tab]").forEach((sec) => { sec.hidden = sec.dataset.tab !== t; });
    try { localStorage.setItem(TAB_KEY, t); } catch { /* preference only */ }
  };
  document.querySelectorAll("#panelTabs button").forEach((b) => { b.onclick = () => { show(b.dataset.tab); document.querySelector(".right").scrollTop = 0; }; });
  show(["design", "colour", "material"].includes(cur) ? cur : "design");
}

function wireKeep() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEEP_KEY)); } catch { /* private window */ }
  for (const i of document.querySelectorAll("#keep input")) {
    if (Array.isArray(saved)) i.checked = saved.includes(i.value);
    i.onchange = () => { try { localStorage.setItem(KEEP_KEY, JSON.stringify([...keeps()])); } catch { /* ignore */ } };
  }
  const k = $("keep");
  document.addEventListener("click", (e) => { if (k.open && !k.contains(e.target)) k.open = false; });
}

// Randomize composes a tile the way a pattern designer would, from one of several recipes built
// on three ideas that make a repeat hold the eye:
//   kaleidoscope: a large motif placed off the symmetry centre, so its turned and mirrored copies
//     overlap into rosettes and lattices;
//   depth: a tone-on-tone underlay (just lighter or darker than the ground) under a bold motif;
//   scale contrast: one big main motif against small accents.
// A style (the chips above the tile) narrows the motif families, how simple the motifs are, the
// recipes, layouts and density, how much each layer varies, and the colour approach. A short
// memory keeps it from reusing recent motifs, families, layouts and recipes, and a coverage
// check re-rolls tiles that come out nearly empty or clogged.
const RECENT = { ids: [], families: [], layouts: [], recipes: [], palettes: [], materials: [] };
const remember = (list, v, max) => { list.push(v); if (list.length > max) list.shift(); };
// Layouts with turns or mirrors: the ones where an off-centre motif forms rosettes.
const SYMMETRIC = ["p2", "pm", "pg", "cm", "pmm", "pmg", "pgg", "cmm", "p4", "p4m", "p4g", "p3", "p3m1", "p31m", "p6", "p6m"];
const STRAIGHT = ["grid", "halfdrop", "brick", "hexgrid"];
const GEOMETRIC = ["Triangles & Rhombs", "Chequers & Squares", "Crosses", "Key Patterns", "Steps & Pavements",
  "Metopes & Right Angles", "Circles", "Waves, Mats & Zigzags", "Rebuilt Geometry", "Generated Geometry", "Voronoi",
  "Islamic Stars", "Tilings & Paving", "Lattices", "Textiles", "Batik"];
const LINEAR = ["Spirals", "Twists & Plaits", "Key Patterns", "Waves, Mats & Zigzags", "Skirls", "Festoons & Scales", "Arabesque & Borders",
  "Generated Geometry", "Procedural", "Voronoi", "Knots & Line Drawings", "Lattices"];
const ABSTRACT = ["Spirals", "Skirls", "Emblems & Waves", "Arabesque & Borders", "Shields & Discs", "Circles", "Festoons & Scales", "Twists & Plaits",
  "Procedural", "Voronoi", "Knots & Line Drawings", "Natural", "Batik", "Florals"];
const FLORAL = ["Florals", "Plants & Lotus", "Palmette & Foliage", "Rosettes & Radiates", "Batik"];

// families: motif families to draw from (all if left out). simple: keep the simplest share of
// motifs by point count (0.35 = the simplest 35%). plain: no line-weight or line-colour changes,
// and only square turns. colours: how the palette is made.
const STYLES = {
  any: { label: "Any", recipes: [["kaleido", 24], ["layered", 20], ["tiling", 16], ["duet", 12], ["frieze", 12], ["cellover", 8], ["scatter", 8], ["mixed", 6]] },
  minimalGeo: { label: "Minimal Geometric", families: GEOMETRIC, simple: 0.35, plain: true, cov: [0.12, 0.45],
    recipes: [["solo", 50], ["duet", 20], ["tiling", 15], ["kaleido", 15]], grad: 0.1, layouts: STRAIGHT.concat(["p4", "pmm", "cmm"]), density: [1, 2, 2, 3],
    colours: "minimal" },
  simple: { label: "Simple Pattern", simple: 0.5, plain: true, cov: [0.18, 0.6],
    recipes: [["solo", 45], ["duet", 25], ["tiling", 15], ["frieze", 15]], grad: 0.15, layouts: STRAIGHT, density: [2, 2, 3, 3, 4], colours: "calm" },
  simpleGeo: { label: "Simple Geometric", families: GEOMETRIC, simple: 0.55, plain: true, cov: [0.2, 0.7],
    recipes: [["solo", 30], ["kaleido", 25], ["tiling", 25], ["duet", 20]], density: [1, 2, 2, 3], colours: "calm", grad: 0.2 },
  simpleAbstract: { label: "Simple Abstract", families: ABSTRACT, simple: 0.5, cov: [0.18, 0.65],
    recipes: [["solo", 30], ["kaleido", 30], ["tiling", 20], ["duet", 20]], density: [1, 2, 2, 3], colours: "calm", freeTurn: true, grad: 0.35 },
  minimalTexture: { label: "Minimal Texture", simple: 0.4, plain: true, cov: [0.15, 0.6],
    recipes: [["scatter", 55], ["tiling", 25], ["solo", 20]], density: [4, 5, 6], small: true, colours: "tonal", grad: 0.15 },
  modern: { label: "Modern Pattern", families: GEOMETRIC.concat(ABSTRACT), simple: 0.6, cov: [0.3, 0.8],
    recipes: [["kaleido", 35], ["tiling", 25], ["duet", 20], ["layered", 20]], layouts: SYMMETRIC.concat(STRAIGHT), density: [1, 1, 2], big: true, colours: "bold", grad: 0.55 },
  floral: { label: "Floral", families: FLORAL, cov: [0.25, 0.8],
    recipes: [["tiling", 45], ["cellover", 10], ["solo", 20], ["duet", 15], ["scatter", 10]], layouts: STRAIGHT, density: [1, 2, 2, 3], colours: "calm", grad: 0.15 },
  line: { label: "Simple Line Pattern", families: LINEAR, simple: 0.6, plain: true, cov: [0.08, 0.5],
    recipes: [["solo", 30], ["kaleido", 30], ["tiling", 20], ["frieze", 20]], density: [1, 2, 2, 3], colours: "line", grad: 0.2 },
  geometric: { label: "Geometric Pattern", families: GEOMETRIC, cov: [0.25, 0.8],
    recipes: [["kaleido", 30], ["tiling", 25], ["layered", 20], ["cellover", 15], ["duet", 10]], colours: "any", grad: 0.3 },
};

// Seasonal styles: one per holiday or region, drawing on its own families (and a few traditional
// ones that suit it) and on its own palettes.
const US = (k) => "US " + k;
const SEASON_RECIPES = [["scatter", 26], ["tiling", 24], ["solo", 18], ["duet", 14], ["frieze", 10], ["cellover", 8]];
const season = (label, families, palettes, extra = {}) => ({ label, season: true, families, colours: "pal:" + palettes.join("|"), recipes: SEASON_RECIPES,
  layouts: STRAIGHT.concat(["pmm", "cmm", "p4m"]), density: [2, 2, 3, 3, 4], cov: [0.2, 0.75], grad: 0.08, ...extra });
Object.assign(STYLES, {
  christmas: season("Christmas", [US("Holiday: Christmas"), US("Season: Winter"), US("Knits: Fair Isle & Nordic")], ["Christmas Classic", "Nordic Christmas", "Candy Cane", "Evergreen & Gold"]),
  winter: season("Winter", [US("Season: Winter"), US("Knits: Fair Isle & Nordic"), US("Region: Pacific Northwest")], ["Winter Frost", "Nordic Christmas", "Pacific Northwest"]),
  halloween: season("Halloween", [US("Holiday: Halloween")], ["Halloween Night", "Pumpkin Patch", "Candy Corn"]),
  thanksgiving: season("Thanksgiving & Autumn", [US("Holiday: Thanksgiving & Autumn"), US("Region: Midwest & Plains")], ["Harvest Table", "Autumn Leaves", "Prairie"]),
  patriotic: season("Fourth of July", [US("Holiday: Patriotic Days"), US("Quilt Blocks")], ["Old Glory", "Fourth of July", "Faded Americana"]),
  valentine: season("Valentine's Day", [US("Holiday: Valentine's Day")], ["Valentine", "Conversation Hearts"]),
  newyear: season("New Year's", [US("Holiday: New Year's")], ["New Year's Eve"]),
  mardigras: season("Mardi Gras", [US("Holiday: Mardi Gras"), US("Region: The South")], ["Mardi Gras"]),
  stpatrick: season("St Patrick's Day", [US("Holiday: St Patrick's Day"), "Knots & Line Drawings"], ["Shamrock"]),
  easter: season("Easter & Spring", [US("Holiday: Easter & Spring")], ["Easter Pastels", "Spring Garden"]),
  fiesta: season("Cinco de Mayo & Dia de Muertos", [US("Holiday: Cinco de Mayo & Dia de Muertos"), US("Region: Southwest")], ["Fiesta", "Dia de Muertos", "Talavera"]),
  hanukkah: season("Hanukkah", [US("Holiday: Hanukkah")], ["Hanukkah"]),
  kwanzaa: season("Kwanzaa & Juneteenth", [US("Holiday: Kwanzaa & Juneteenth"), "Textiles"], ["Kwanzaa", "Juneteenth"]),
  lunar: season("Lunar New Year", [US("Holiday: Lunar New Year"), "Chinese"], ["Lunar New Year"]),
  summer: season("Summer & Beach", [US("Season: Summer & Beach"), US("Region: Gulf & Florida"), US("Region: New England")], ["Summer Picnic", "Beach House", "Gulf Coast"]),
  school: season("Back to School", [US("Season: Back to School")], ["Back to School"]),
  quilt: season("Quilt", [US("Quilt Blocks")], ["Quilt Calico", "Amish Plain", "Faded Americana", "Pennsylvania Dutch"],
    { recipes: [["tiling", 60], ["solo", 25], ["cellover", 15]], density: [1, 1, 2] }),
  regional: season("American Regional",
    ["Pennsylvania Dutch", "New England", "Western & Texas", "Southwest", "Pacific Northwest", "Gulf & Florida", "The South", "Hawaii", "Midwest & Plains"].map((r) => US("Region: " + r)),
    ["Pennsylvania Dutch", "New England Nautical", "Western Bandana", "Southwest Desert", "Pacific Northwest", "Gulf Coast", "Southern Magnolia", "Aloha", "Prairie"]),
});

// Palettes per style. Each returns set 1's four colours; further sets come from companions().
function stylePalette(kind) {
  if (kind.startsWith("pal:")) {
    // A seasonal style: one of its own palettes.
    const names = kind.slice(4).split("|"), n = names[Math.floor(Math.random() * names.length)];
    const p = PALETTES.find((q) => q[0] === n);
    if (p) { state.paletteName = n; return p.slice(1); }
  }
  const historical = () => { const [n, ...cols] = PALETTES[Math.floor(Math.random() * PALETTES.length)]; state.paletteName = n + " (historical)"; return cols; };
  const theory = (opts) => { const g = generate(opts); state.paletteName = g.name; return g.colours; };
  if (kind === "minimal") {
    // Two or three colours: Fill B repeats Fill A, often on a light ground.
    const [g, ink, a] = theory({ scheme: Math.random() < 0.5 ? "monochrome" : "analogous", mood: "muted", ground: Math.random() < 0.7 ? "light" : "any" });
    state.paletteName += ", two-tone";
    return [g, ink, a, a];
  }
  if (kind === "calm") return Math.random() < 0.45 ? historical() : theory({ mood: Math.random() < 0.6 ? "muted" : "balanced" });
  if (kind === "tonal") {
    // Tone-on-tone with a little more contrast than an underlay: texture, not pattern.
    const [g] = theory({ mood: "muted" });
    const t = tonal(g, Math.random, 2);
    state.paletteName = "Tone-on-tone";
    return [g, ...t];
  }
  if (kind === "bold") return theory({ scheme: ["complementary", "split", "triadic", "square"][Math.floor(Math.random() * 4)], mood: Math.random() < 0.6 ? "vivid" : "balanced" });
  if (kind === "line") {
    // Lines only: both fills take the ground colour, so just the drawing shows.
    const [g, ink] = Math.random() < 0.4 ? historical() : theory({ mood: Math.random() < 0.5 ? "muted" : "balanced" });
    state.paletteName = (state.paletteName || "") + ", lines only";
    return [g, ink, g, g];
  }
  return Math.random() < 0.4 ? historical() : theory({});
}

// How far apart two palettes look: the ground counts double, since it covers most of the tile,
// and the other three are matched to their nearest counterpart, so a reordered palette still
// counts as the same one. Oklab distance, about 0.1 for a clearly different colour.
function paletteGap(p, q) {
  const lab = (h) => hexToOklab(h), d = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  const P = p.slice(0, 4).map(lab), Q = q.slice(0, 4).map(lab);
  let s = 2 * d(P[0], Q[0]);
  for (let i = 1; i < 4; i++) s += Math.min(...Q.slice(1).map((c) => d(P[i], c)));
  return s / 5;
}
// A style palette that doesn't look like the last few: it tries a handful and keeps the first
// clearly different one (or the most different), and remembers it.
function freshPalette(kind) {
  let best = null;
  for (let t = 0; t < 16; t++) {
    const cols = stylePalette(kind), name = state.paletteName;
    if (RECENT.palettes.some((r) => r.name === name && !kind.startsWith("pal:"))) continue;
    const gap = RECENT.palettes.length ? Math.min(...RECENT.palettes.map((r) => paletteGap(cols, r.cols))) : 1;
    if (!best || gap > best.gap) best = { cols, name, gap };
    if (gap > 0.13) break;
  }
  if (!best) { best = { cols: stylePalette(kind), name: state.paletteName }; }
  state.paletteName = best.name;
  remember(RECENT.palettes, { cols: best.cols, name: best.name }, 6);
  return best.cols;
}

async function randomize() {
  const keep = keeps();
  const style = STYLES[state.style] || STYLES.any;
  const rnd = Math.random, range = (a, b) => a + (b - a) * rnd();
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const weighted = (pairs) => { let t = pairs.reduce((s, p) => s + p[1], 0) * rnd(); for (const [v, w] of pairs) if ((t -= w) <= 0) return v; return pairs[0][0]; };
  // The motif pool for this style: its families, then the simplest share by point count.
  const narrow = (pool) => {
    let p = style.families ? pool.filter((c) => style.families.includes(c.family)) : pool;
    if (style.simple && p.length > 20) {
      const pts = p.map((c) => c.points || 0).sort((a, b) => a - b), cut = pts[Math.floor(pts.length * style.simple)];
      p = p.filter((c) => (c.points || 0) <= cut);
    }
    return p.length ? p : pool;
  };
  const list = approved();
  const stamps = narrow(list.filter((c) => c.kind === "stamp")), bands = narrow(list.filter((c) => c.kind === "band"));
  const allCells = list.filter((c) => c.kind === "cell");
  const famCells = style.families ? allCells.filter((c) => style.families.includes(c.family)) : allCells;
  const cells = famCells.length ? famCells : allCells;
  // A motif not used lately, from a family not used lately (if the pool allows). With `like`,
  // it prefers the same plate or family, since those were drawn to go together.
  const fresh = (pool, like = null) => {
    let p = pool.filter((c) => !RECENT.ids.includes(c.id));
    if (like) {
      const kin = p.filter((c) => c.id !== like.id && (c.page === like.page || c.family === like.family));
      if (kin.length && rnd() < 0.6) p = kin;
    } else {
      const other = p.filter((c) => !RECENT.families.includes(c.family));
      if (other.length) p = other;
      // The code-generated motifs are few beside the traced plates, so give them a fair share.
      const gen = p.filter((c) => c.flags?.includes("generated"));
      if (gen.length && rnd() < 0.3) p = gen;
    }
    const c = pick(p.length ? p : pool);
    remember(RECENT.ids, c.id, 40);
    return c;
  };
  const wrap1 = (v) => ((v % 1) + 1) % 1;
  const flair = (l, accent = false) => {
    if (rnd() < 0.3) l.flip = true;
    if (style.colours !== "line" && rnd() < 0.3) l.swap = true;
    if (style.colours === "line") { l.weight = Math.round(range(1, 6)); return l; }
    if (style.plain) return l;
    if (rnd() < 0.3) l.weight = Math.round(rnd() < 0.35 ? range(-5, -1) : range(2, accent ? 8 : 12));
    const slot = rnd();
    if (slot > 0.92) l.inkSlot = "f1"; else if (slot > 0.88) l.inkSlot = "ground";
    return l;
  };
  const turn = () => (style.plain ? pick([0, 0, 0, 45, 90])
    : style.freeTurn ? Math.round(range(-180, 180))
      : pick([0, 0, 45, 90, 180, Math.round(range(-30, 30)), Math.round(range(-180, 180))]));
  const stamp = async (c, x, y, scale, accent = false) => {
    await loadMotif(c.id);
    return flair({ id: c.id, ...DEFAULTS.stamp, x: +wrap1(x).toFixed(3), y: +wrap1(y).toFixed(3), scale: +scale.toFixed(3), rot: turn() }, accent);
  };
  const band = async (c, y, extra = {}) => {
    await loadMotif(c.id);
    return flair({ id: c.id, ...DEFAULTS.band, y: wrap1(y), n: 2 + Math.floor(rnd() * 7), rows: 1 + Math.floor(rnd() * 3),
      yscale: +range(0.6, 1.6).toFixed(2), ...extra });
  };
  // A quiet pattern under everything, coloured tone-on-tone with the ground (set `set`).
  const underlay = async (set) => {
    let l;
    if (cells.length && (rnd() < 0.55 || !bands.length)) {
      const c = fresh(cells);
      await loadMotif(c.id);
      l = { id: c.id, ...DEFAULTS.cell, n: 3 + Math.floor(rnd() * 5) };
    } else {
      const c = fresh(bands);
      await loadMotif(c.id);
      l = { id: c.id, ...DEFAULTS.band, y: 0, n: 5 + Math.floor(rnd() * 6), rows: 3 + Math.floor(rnd() * 5), yscale: +range(0.5, 1).toFixed(2) };
    }
    l.set = set;
    l.under = true;
    return l;
  };
  const allowUnder = !style.plain && style.colours !== "tonal";

  // How much of the tile the pattern covers, from a small black-on-white render (underlays,
  // trim edge and patch left out).
  const coverage = (ls, lay, d) => {
    const test = { ...clone(project), layout: lay, density: d ?? project.density, layers: ls.filter((l) => !l.under),
      palette: ["#ffffff", ...Array(3).fill(style.colours === "line" ? ["#000000", "#ffffff", "#ffffff"] : ["#000000", "#000000", "#000000"]).flat()],
      trim: null, patch: null };
    const c = renderTile(96, "color", test, state.motifs), cv = c.canvas || c;
    const px = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    let on = 0, all = 0;
    for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 128) continue; all++; if (px[i] < 128) on++; }
    return all ? on / all : 0;
  };
  const [covLo, covHi] = style.cov || [0.22, 0.8];

  let layout = keep.has("layout") ? project.layout : null;
  let layers = null, recipe = null, density = null, best = null;
  for (let attempt = 0; attempt < 6 && !keep.has("motifs"); attempt++) {
    const usable = style.recipes.filter(([r]) => !RECENT.recipes.includes(r)
      && (!["frieze", "mixed"].includes(r) || bands.length) && (!["cellover", "tiling"].includes(r) || cells.length));
    recipe = weighted(usable.length ? usable : style.recipes);
    let lay = layout;
    if (!lay) {
      let pool = recipe === "kaleido" ? SYMMETRIC : style.layouts || Object.keys(LAYOUTS);
      if (style.layouts && recipe === "kaleido") pool = pool.filter((k) => style.layouts.includes(k)).concat(pool.length ? [] : SYMMETRIC);
      const fresher = pool.filter((k) => !RECENT.layouts.includes(k));
      lay = pick(fresher.length ? fresher : pool.length ? pool : SYMMETRIC);
    }
    const L = LAYOUTS[lay], S = L.scale * (style.big ? 1.15 : style.small ? 0.7 : 1), [px, py] = L.pos;
    layers = [];
    if (recipe === "solo") {
      layers.push(await stamp(fresh(stamps), px, py, S * range(0.75, 1.1)));
      density = pick(style.density || [1, 2, 2, 3]);
    } else if (recipe === "kaleido") {
      // Off the symmetry centre and larger than "safe", so the copies meet and interlock.
      const hero = fresh(stamps);
      layers.push(await stamp(hero, range(0, 1), range(0, 1), S * range(1.0, 1.7)));
      if (!style.plain && rnd() < 0.5) { const a = await stamp(fresh(stamps, hero), px, py, S * range(0.3, 0.55), true); a.set = 1; layers.push(a); }
      if (allowUnder && rnd() < 0.35) layers.unshift(await underlay(2));
      density = pick(style.density || [1, 1, 2]);
    } else if (recipe === "layered") {
      // Tone-on-tone underlay, a bold main motif, sometimes an accent between.
      layers.push(await underlay(1));
      const hero = fresh(stamps);
      layers.push(await stamp(hero, px, py, S * range(0.9, 1.35)));
      if (rnd() < 0.45) { const a = await stamp(fresh(stamps, hero), px + 0.5, py + 0.5, S * range(0.25, 0.45), true); a.set = 2; layers.push(a); }
      density = pick(style.density || [1, 2, 2]);
    } else if (recipe === "duet") {
      // A big main motif and a much smaller accent: scale contrast.
      const hero = fresh(stamps);
      layers.push(await stamp(hero, px, py, S * range(1.0, 1.4)));
      const a = await stamp(fresh(stamps, hero), px + 0.5, py + 0.5, S * range(0.22, 0.42), true);
      if (!style.plain && rnd() < 0.6) a.set = 1;
      layers.push(a);
      density = pick(style.density || [1, 2, 2, 3]);
    } else if (recipe === "frieze") {
      // Borders framing a field: a bold motif between them, or a second border.
      const b1 = fresh(bands);
      if (allowUnder && rnd() < 0.4) layers.push(await underlay(2));
      layers.push(await band(b1, 0, { rows: 1 }));
      if (rnd() < 0.35) { const b2 = await band(fresh(bands, b1), 0.5, { rows: 1 }); if (!style.plain) b2.set = 1; layers.push(b2); }
      else { const s2 = await stamp(fresh(stamps, b1), px, 0.5, S * range(0.6, 1.0)); if (!style.plain && rnd() < 0.5) s2.set = 1; layers.push(s2); }
      density = pick(style.density || [1, 1, 2]);
    } else if (recipe === "tiling") {
      // An all-over tiling (geometric, procedural or Voronoi) as the pattern itself, sometimes
      // with a small motif dotted over it in its own colours.
      const c = fresh(cells);
      await loadMotif(c.id);
      // Finely detailed tilings (many points) already carry lots of repeats inside one cell.
      const busy = (c.points || 0) > 5000;
      const n = busy ? 1 + Math.floor(rnd() * 2) : style.small ? 4 + Math.floor(rnd() * 4) : style.big ? 1 + Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 3);
      layers.push(flair({ id: c.id, ...DEFAULTS.cell, n }));
      if (!style.plain && rnd() < 0.3) { const a = await stamp(fresh(stamps), px, py, S * range(0.25, 0.45), true); a.set = 1; layers.push(a); }
      density = pick(style.density || [1, 2, 2, 3]);
    } else if (recipe === "cellover") {
      // A colourful cell pattern as the ground, with a bold motif on top in its own colours.
      const c = fresh(cells);
      await loadMotif(c.id);
      layers.push(flair({ id: c.id, ...DEFAULTS.cell, n: 2 + Math.floor(rnd() * 4) }));
      const s2 = await stamp(fresh(stamps), px, py, S * range(0.6, 1.0));
      s2.set = 1;
      layers.push(s2);
      density = pick(style.density || [1, 2]);
    } else if (recipe === "scatter") {
      // Small motifs, densely repeated: an all-over texture. Two sizes unless the style is plain.
      const a = fresh(stamps);
      layers.push(await stamp(a, px, py, S * range(0.7, 1.1)));
      if (!style.plain) { const b = await stamp(fresh(stamps, a), px + 0.5, py + 0.5, S * range(0.3, 0.5), true); b.set = 1; layers.push(b); }
      density = pick(style.density || [3, 4, 5]);
    } else {
      // Border, main motif and accent, each in its own colour set.
      const b = fresh(bands);
      layers.push(await band(b, 0, { rows: 1 }));
      const hero = await stamp(fresh(stamps, b), px, 0.5, S * range(0.7, 1.0));
      hero.set = 1;
      layers.push(hero);
      const acc = await stamp(fresh(stamps, b), px + 0.5, 0.5, S * range(0.22, 0.35), true);
      acc.set = 2;
      layers.push(acc);
      density = pick(style.density || [1, 2]);
    }
    if (!layers.length) return;
    // A tiling covers the whole tile by design, so only a lines-only tiling needs the check.
    const cov = recipe === "tiling" && style.colours !== "line" ? (covLo + covHi) / 2 : coverage(layers, lay, density);
    const off = Math.max(0, covLo - cov, cov - covHi);
    if (!best || off < best.off) best = { layers, density, recipe, lay, off };
    if (!off) break;
  }
  if (best) ({ layers, density, recipe } = best), (layout = best.lay);
  if (!layout) layout = project.layout;
  // On a rug, Randomize makes a new field and a new build: a medallion (or none, for an allover
  // rug), quarter medallions in a rectangle's corners, and two to four borders of varied widths
  // (a main band between guard stripes, sometimes a second band), plus the rectangle's
  // edge (never its proportions). Tick Keep > Rug shape to keep the build: its parts then stay where
  // they are and only get fresh motifs. Parts that share a motif still share one (corners match
  // the medallion, guard stripes match), and outside the seasonal styles the holiday motifs stay
  // off the rug.
  let rugPatch = null;
  if (layers && project.rug?.on) {
    const trad = (pool) => { const t = style.season ? pool : pool.filter((c) => !String(c.family || "").startsWith("US ")); return t.length ? t : pool; };
    const rect = isRect(), braided = !rect && project.rug.braid;
    const keepShape = keep.has("rugshape") || braided;
    let parts;
    if (keepShape) {
      parts = project.layers.filter((l) => ["centre", "corner", "ring"].includes(l.role)).map(clone);
    } else {
      const ord = (v) => +v.toFixed(3), med = rnd() < 0.85, corner = rect ? "mitre" : RING_DEFAULTS.corner;
      const backs = () => pick(["ground", "ground", "f2", "f2", "f1"]);
      parts = [];
      if (med) {
        parts.push({ id: "c?", ...DEFAULTS.stamp, role: "centre", set: pick([0, 1]),
          centre: { ...CENTRE_DEFAULTS, size: ord(rect ? range(0.3, 0.52) : range(0.24, 0.5)), back: pick(["none", "f2", "f2", "ground"]) } });
        if (rect && rnd() < 0.75) parts.push({ id: "c?", ...DEFAULTS.stamp, role: "corner", set: parts[0].set,
          corner: { ...CORNER_DEFAULTS, size: ord(range(0.3, 0.55)), back: parts[0].centre.back } });
      }
      // Borders from the outside in: a guard stripe, the main band, a guard stripe, and now and
      // then a second, narrower band inside. Guard stripes share one motif.
      let out = 1;
      const ring = (id, w, extra = {}) => {
        const inner = ord(Math.max(0.35, out - w));
        parts.push({ id, ...DEFAULTS.band, role: "ring", set: 2, ring: { ...RING_DEFAULTS, outer: ord(out), inner, count: 0, back: backs(), corner }, ...extra });
        out = inner;
      };
      const guard = rnd() < 0.85, gw = range(0.03, 0.07);
      if (guard) ring("g?", gw);
      ring("m?", range(0.1, 0.22));
      if (guard) ring("g?", gw, { flip: true });
      if (rnd() < 0.35) ring("s?", range(0.05, 0.1));
      // The rectangle's edge changes too; its proportions (the rug's size) stay as set.
      if (rect) rugPatch = { edge: pick(["fringe", "fringe", "binding", "serging"]) };
    }
    const was = {};
    for (const l of parts) {
      if (was[l.id]) { l.id = was[l.id]; continue; }
      // A kept part takes a motif of the kind it has; a new one: borders take bands, the rest stamps.
      const kind = keepShape ? state.byId.get(baseId(l.id))?.kind || state.motifs.get(l.id)?.kind : l.role === "ring" ? "band" : "stamp";
      const pool = trad(kind === "band" ? bands : kind === "cell" ? cells : stamps);
      if (!pool.length) continue;
      const c = fresh(pool);
      await loadMotif(c.id);
      was[l.id] = c.id;
      l.id = c.id;
    }
    for (const l of layers) l.role = "field";
    layers = [...layers, ...parts];
  }
  if (recipe) remember(RECENT.recipes, recipe, 2);
  if (!keep.has("layout")) remember(RECENT.layouts, layout, 5);
  const lead = layers?.find((l) => !l.under && !l.set) || layers?.find((l) => !l.under);
  if (lead) remember(RECENT.families, state.byId.get(baseId(lead.id))?.family, 4);

  // Colour sets the new layers use, so the palette brings colours for each; an underlay's set
  // gets tone-on-tone colours from the ground.
  const sets = layers ? 1 + Math.max(0, ...layers.map((l) => l.set || 0)) : setsUsed();
  let palette = null;
  if (!keep.has("colours")) {
    const cols = freshPalette(style.colours || "any");
    palette = [...cols, ...(sets > 1 ? companions(cols, sets - 1) : []), ...project.palette.slice(4 + 3 * (sets - 1))];
  } else if (layers && sets > setsUsed()) {
    palette = [...project.palette.slice(0, 4), ...companions(project.palette.slice(0, 4), sets - 1)];
  }
  const under = layers?.find((l) => l.under);
  if (under) {
    palette = palette || [...project.palette];
    palette.splice(1 + 3 * under.set, 3, ...tonal(palette[0]));
  }
  // Gradient mixes: some layers run each colour into a second one.
  layers?.forEach((l) => {
    if (l.under || rnd() >= (style.grad ?? 0.3)) return;
    const mix = style.colours === "line" ? pick(["hue", "light"]) : pick(["partner", "partner", "hue", "light"]);
    l.grad = { type: rnd() < 0.6 ? "linear" : "radial", mix, amt: +range(0.5, 1).toFixed(2), angle: pick([0, 45, 90, 135, -45, 90]) };
  });
  // Generated patterns often get a shape of their own, so the same tile rarely comes back.
  if (layers && !state.genDown) {
    await Promise.all(layers.map(async (l) => {
      const c = genOf(l.id);
      if (!c || rnd() < 0.3) return;
      const id = variantId(c.id, randomParams(c, paramsOf(c.id), 0.6));
      await loadMotif(id);
      if (!state.genDown) l.id = id;
    }));
  }
  layers?.forEach((l) => delete l.under);
  state.variations = null;
  // A material from the ones that suit what is being made (on a rug, the rug materials, and not
  // Flat), not one of the last few, keeping the real size, stitch size and wear already set.
  let material = null;
  if (!keep.has("material")) {
    const pool = Object.keys(MATERIAL_PRESETS).filter((k) => !project.rug?.on || (forRugs(k) && k !== "flat"));
    const fresher = pool.filter((k) => !RECENT.materials.includes(k));
    const key = pick(fresher.length ? fresher : pool);
    remember(RECENT.materials, key, Math.max(1, Math.min(8, Math.floor(pool.length / 2))));
    material = presetMaterial(key);
    if (project.rug?.on) {
      const nSets = Math.min(MAX_SETS, layers ? sets : setsUsed());
      // A mix: now and then one colour set (on a rug the borders are usually set 3, the
      // medallion set 2) is made of a different rug material, e.g. flat-woven borders round a
      // pile field.
      if (nSets > 1 && rnd() < 0.4) {
        const other = pick(pool.filter((k) => k !== key));
        if (other) material = applyPreset(material, other, String(1 + Math.floor(rnd() * (nSets - 1))));
      }
      // Carving: on cut pile, each colour gets its own pile height now and then, the motif
      // standing proud and the outlines sunk, or the other way round.
      if (rnd() < 0.6) {
        const style = pick(["proud", "proud", "sunk", "random"]);
        for (let k = 1; k < 1 + 3 * nSets; k++) {
          const z = zoneOf(material, k);
          if (z?.type !== "pile") continue;
          const ink = k % 3 === 1;
          const puff = style === "proud" ? (ink ? range(0.05, 0.25) : range(0.75, 1))
            : style === "sunk" ? (ink ? range(0.7, 0.9) : range(0.15, 0.4)) : range(0.1, 1);
          material[ZONE_KEYS[k]] = { ...z, puff: +puff.toFixed(2) };
        }
      }
    }
  }
  mutate(() => {
    if (!keep.has("layout")) { project.layout = layout; if (density) project.density = density; }
    if (layers) { project.layers = layers; state.activeLayer = layers.length > 1 && under ? 1 : 0; }
    if (rugPatch) project.rug = { ...project.rug, ...rugPatch };
    if (palette) project.palette = palette;
    if (material) { const was = project.material || {}; project.material = { ...material, scale: was.scale ?? material.scale, tileCm: was.tileCm ?? material.tileCm, wear: was.wear }; }
    ensureSets();
  }, true);
  state.recipe = recipe;
}

// The style chips above the tile: picking one makes a pattern in that style at once, and
// Randomize keeps using it. Remembered per browser.
const STYLE_KEY = "motifloom.style";
function wireStyles() {
  try { state.style = localStorage.getItem(STYLE_KEY) || "any"; } catch { state.style = "any"; }
  if (!STYLES[state.style]) state.style = "any";
  const host = $("styles");
  const paint = () => {
    host.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.style === state.style));
    $("styleName").textContent = STYLES[state.style].label;
  };
  const head = el("p", { className: "menuhead", textContent: "US holidays and seasons" });
  head.style.flexBasis = "100%";
  host.replaceChildren(...Object.entries(STYLES).flatMap(([k, s], i, all) => {
    const b = el("button", { className: "chip", textContent: s.label, type: "button" });
    b.dataset.style = k;
    b.onclick = () => {
      state.style = k;
      try { localStorage.setItem(STYLE_KEY, k); } catch { /* private window */ }
      paint();
      $("styleMenu").open = false;
      randomize();
    };
    return s.season && !all[i - 1][1].season ? [head, b] : [b];
  }));
  paint();
}

// ---- Export -----------------------------------------------------------------------

function blobOf(canvas) { return new Promise((res) => canvas.toBlob(res, "image/png")); }

function canvasOf(px, n) {
  const c = newCanvas(n, n);
  c.getContext("2d").putImageData(new ImageData(px, n, n), 0, 0);
  return c;
}

// A strip is the tile laid end to end. The tile repeats sideways, so the strip does too,
// and every map in the set lines up pixel for pixel.
function stripOf(c, A) {
  if (A === 1) return c;
  const s = newCanvas(c.width * A, c.height), x = s.getContext("2d");
  for (let i = 0; i < A; i++) x.drawImage(c, i * c.width, 0);
  return s;
}

async function exportMaterial(folder, size, status, A = 1) {
  const mat = materialOf(project);
  status.textContent = `Baking ${MATERIAL_PRESETS[mat.preset]?.label ?? "custom"} material at ${size}…`;
  const out = await runBake(bake.worker, size, true);
  if (project.normalFormat === "opengl") for (let i = 1; i < out.nrm.length; i += 4) out.nrm[i] = 255 - out.nrm[i];
  const maps = [["BaseColor", out.alb], ["Normal", out.nrm], ["Height", out.height], ["Roughness", out.rough], ["AO", out.ao], ["ORM", out.orm]];
  if (out.metal) maps.push(["Metallic", out.metal]);
  if (out.opacity) maps.push(["Opacity", out.opacity]);
  if (out.wear) maps.push(["Wear", out.wear]);
  if (out.variation) maps.push(["Variation", out.variation]);
  maps.push(["ColorMask", out.colormask || null]);
  for (const s of [2, 3]) if (out["colormask" + s]) maps.push(["ColorMask" + s, out["colormask" + s]]);
  if (out.shade) maps.push(["Shade", out.shade]);
  // Fur: strand height and the way the hair lies, for engine fur (shell or fin) shaders.
  if (out.loft) maps.push(["FurLength", out.loft]);
  if (out.flow) maps.push(["FurFlow", out.flow]);
  for (const [suffix, px] of maps) {
    status.textContent = `Writing ${suffix}…`;
    const c = stripOf(px ? canvasOf(px, size) : renderTile(size, "mask", project, state.motifs), A);
    const res = await putExport(folder, `T_${folder}_${suffix}.png`, await blobOf(c));
    if (!res.ok) throw new Error(`The server refused ${suffix}.`);
  }
  const geo = isDecal() ? { ok: true } : seamReport(project, state.motifs, Math.min(size, 2048));
  const problems = [];
  if (!geo.ok) problems.push(`pattern seam check failed (${(geo.bad * 100).toFixed(2)}% of edge pixels differ)`);
  if (out.seam > 3 && !isDecal()) problems.push(`material edges change ${out.seam.toFixed(1)}× faster than the interior`);
  const meta = { ...project, export: { width: size * A, height: size, shape: A === 1 ? "square" : `strip ${A}:1`, ms: out.ms, materialSeamRatio: +out.seam.toFixed(3), counts: out.counts,
    orm: "R = ambient occlusion, G = roughness, B = metallic", wear: "R = dirt, G = fade, B = fraying and pilling",
    recolour: RECOLOUR, zones: zoneNames(),
    grout: [0.64, 0.62, 0.58], cut: !!out.cut, palette: project.palette,
    variation: "Tile at a different scale from the texture (for example 0.23x) and multiply into colour or roughness", normal: project.normalFormat } };
  if (out.loft) Object.assign(meta.export, {
    fur: { length: "FurLength: how high the strands stand (white = the full fur length)", flow: "FurFlow: R = x (right), G = y (down the texture), 0.5 = no lean",
      lengthTiles: +(out.furLen || 0).toFixed(5), lengthCm: +((out.furLen || 0) * (project.material.tileCm ?? 30)).toFixed(2) } });
  await putExport(folder, `${folder}_project.json`, JSON.stringify(meta, null, 1));
  if (out.strands) {
    // Every strand of one tile, for growing real hair (tools/blender_motifloom.py grow_fur).
    status.textContent = "Writing strands…";
    const info = out.strandInfo, d = out.strands, r4 = (v) => Math.round(v * 1e5) / 1e5;
    const rows = [];
    for (let k = 0; k < info.count; k++) rows.push(Array.from(d.subarray(k * info.stride, (k + 1) * info.stride), r4));
    const body = JSON.stringify({ ...info, tileCm: project.material.tileCm ?? 30, layout: "8 x (u, v, height) in tiles, then r, g, b (display 0..1), tip mix, root radius (tiles), guard 0/1; radius narrows to tipWidth x root at the tip", strands: rows });
    await putExport(folder, `${folder}_strands.json`, body);
  }
  return { count: maps.length, problems, ms: out.ms };
}

const RECOLOUR = "flat = ground*(1-R-G-B) + ink*R + fillA*G + fillB*B; if not cut out, flat = mix(grout, flat, ColorMask.A); colour = flat * Shade * 2. "
  + "With ColorMask2 (and 3), their R, G, B are ink, fill A and fill B of set 2 (and 3): add them the same way and take them off the ground weight too.";
const zoneNames = () => ["Ground", ...ZONE_LABELS.slice(0, 3 * setsUsed())];

const safeName = (s) => String(s || "tile").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60) || "tile";

function exportShape() {
  const A = +$("shape").value, size = +$("size").value / A; // size is the tile, and the strip's height
  if (A === 1 && size > 4096) throw new Error("8192 is for strips. Pick a strip shape, or a smaller size for a square tile.");
  return { A, size };
}

// Every export file goes to the server (exports/<folder>/); during Export it is also kept, so
// the set can be downloaded as one zip.
let exportKeep = null;
function putExport(folder, file, body) {
  exportKeep?.push([file, body]);
  return fetch(`/api/export?folder=${folder}&file=${file}`, { method: "POST", body });
}

async function exportSet() {
  const btn = $("export"), status = $("exportStatus");
  btn.disabled = true;
  exportKeep = [];
  try {
    const { A, size } = exportShape(), folder = safeName(project.name);
    const msg = await exportOne(folder, size, A, status);
    status.textContent = "Zipping…";
    const zip = await makeZip(exportKeep);
    downloadBlob(zip, folder + ".zip");
    const again = el("a", { href: "#", textContent: "Download again" });
    again.onclick = (e) => { e.preventDefault(); downloadBlob(zip, folder + ".zip"); };
    status.replaceChildren(msg + ` Downloaded as ${folder}.zip (${Math.max(1, Math.round(zip.size / 1048576))} MB). `, again);
  } catch (e) {
    status.textContent = "Export failed: " + e.message.split("\n")[0];
  } finally {
    exportKeep = null;
    btn.disabled = false;
  }
}

async function exportOne(folder, size, A, status) {
  if (materialOf(project).preset !== "flat") {
    const r = await exportMaterial(folder, size, status, A);
    return (r.problems.length ? "Warning: " + r.problems.join("; ") + ". " : "")
      + `Saved ${r.count} maps (${size * A} × ${size}) to exports/${folder}/ (material baked in ${(r.ms / 1000).toFixed(1)} s).`;
  }
  {
    const maps = [["BaseColor", "color"], ["ColorMask", "mask"], ["Height", "height"], ["Normal", "normal"]];
    for (let s = 1; s < setsUsed(); s++) maps.push(["ColorMask" + (s + 1), "mask", s]);
    let failure = null;
    for (const [suffix, mode, set] of maps) {
      status.textContent = `Rendering ${suffix} at ${size}…`;
      await new Promise((r) => setTimeout(r, 20));
      const c = stripOf(renderTile(size, mode, project, state.motifs, set), A);
      if (mode === "color" && !isDecal()) {
        const s = seamReport(project, state.motifs, Math.min(size, 2048));
        if (!s.ok) failure = `Seam check failed: ${(s.bad * 100).toFixed(2)}% of edge pixels differ.`;
      }
      const res = await putExport(folder, `T_${folder}_${suffix}.png`, await blobOf(c));
      if (!res.ok) throw new Error(`The server refused ${suffix}.`);
    }
    let count = maps.length;
    if (project.trim?.on || isDecal()) {
      // Opacity from the strip's alpha, for engines that want it as its own map.
      const m = renderTile(size, "mask", project, state.motifs), d = m.getContext("2d").getImageData(0, 0, size, size);
      for (let i = 0; i < d.data.length; i += 4) { const a = d.data[i + 3]; d.data[i] = d.data[i + 1] = d.data[i + 2] = a; d.data[i + 3] = 255; }
      const res = await putExport(folder, `T_${folder}_Opacity.png`, await blobOf(stripOf(canvasOf(d.data, size), A)));
      if (!res.ok) throw new Error("The server refused Opacity.");
      count++;
    }
    const meta = { ...project, export: { width: size * A, height: size, shape: A === 1 ? "square" : `strip ${A}:1`, recolour: RECOLOUR, zones: zoneNames() } };
    await putExport(folder, `${folder}_project.json`, JSON.stringify(meta, null, 1));
    return (failure ? failure + " " : "") + `Saved ${count} maps (${size * A} × ${size}) to exports/${folder}/`;
  }
}

// ---- Batch export -----------------------------------------------------------------

function renderBatch() {
  const host = $("batchBody");
  host.replaceChildren(el("p", { className: "hint", textContent: "Every ticked material in every ticked colourway, each to its own folder. Uses the shape and size above." }));
  const mats = el("div", { className: "checks" }), pals = el("div", { className: "checks" });
  const cur = materialOf(project).preset;
  const matKeys = [...Object.keys(MATERIAL_PRESETS).map((k) => [k, MATERIAL_PRESETS[k].label]), ...state.presets.map((p) => ["saved:" + p.name, p.name])];
  for (const [k, label] of matKeys) mats.append(el("label", {}, el("input", { type: "checkbox", value: k, checked: k === cur }), label));
  pals.append(el("label", {}, el("input", { type: "checkbox", value: "current", checked: true }), "Current colours"));
  PALETTES.forEach(([n], i) => pals.append(el("label", {}, el("input", { type: "checkbox", value: String(i) }), n)));
  const go = el("button", { className: "ghost wide", textContent: "Export batch" }), out = el("p", { className: "hint", role: "status" });
  go.onclick = () => runBatch(mats, pals, go, out);
  host.append(el("h2", { textContent: "Materials" }), mats, el("h2", { textContent: "Colourways" }), pals, go, out);
}

async function runBatch(mats, pals, go, out) {
  const mk = [...mats.querySelectorAll("input:checked")].map((i) => i.value);
  const pk = [...pals.querySelectorAll("input:checked")].map((i) => i.value);
  if (!mk.length || !pk.length) { out.textContent = "Tick at least one material and one colourway."; return; }
  const base = project, total = mk.length * pk.length;
  let done = 0;
  go.disabled = true;
  try {
    const { A, size } = exportShape();
    for (const m of mk) for (const pv of pk) {
      const pj = JSON.parse(JSON.stringify(base));
      const saved = m.startsWith("saved:") ? state.presets.find((p) => "saved:" + p.name === m) : null;
      const keep = materialOf(base);
      pj.material = saved ? JSON.parse(JSON.stringify(saved.material)) : applyPreset(keep, m);
      const palName = pv === "current" ? "Current" : PALETTES[+pv][0];
      pj.palette = withExtras(pv === "current" ? (saved?.palette ?? base.palette) : PALETTES[+pv].slice(1), base.palette);
      ensureSets(pj);
      const folder = safeName(`${base.name}_${saved ? saved.name : MATERIAL_PRESETS[m].label}_${palName}`);
      project = pj;
      out.textContent = `Exporting ${done + 1} of ${total}: ${folder}…`;
      await exportOne(folder, size, A, out);
      done++;
    }
    out.textContent = `Exported ${done} sets to exports/, one folder each.`;
  } catch (e) {
    out.textContent = `Stopped after ${done} of ${total}: ${e.message.split("\n")[0]}`;
  } finally {
    project = base;
    go.disabled = false;
  }
}

// ---- Trim sheet -------------------------------------------------------------------
// Several trims stacked in one square texture. Each row is a strip that tiles sideways;
// rows are power-of-two heights so every strip is a whole number of tile repeats.

function saveSheet() { try { localStorage.setItem("motifloom.sheet", JSON.stringify(state.sheet)); } catch { /* preference only */ } }

function renderSheet() {
  const host = $("sheetBody");
  host.replaceChildren(el("p", { className: "hint", textContent: "Add trims one at a time. Each becomes a row that tiles sideways. 2, 4 or 8 rows fit a square texture; unused rows stay empty." }));
  state.sheet.forEach((r, i) => {
    const x = el("button", { className: "icon", textContent: "✕", title: "Remove row" });
    x.onclick = () => { state.sheet.splice(i, 1); saveSheet(); renderSheet(); };
    host.append(el("div", { className: "sheetrow" }, el("span", { textContent: String(i + 1) }), el("span", { textContent: r.label }), x));
  });
  const add = el("button", { className: "ghost small", textContent: "Add current as a row", disabled: state.sheet.length >= 8 });
  add.onclick = () => {
    const label = `${project.name} · ${MATERIAL_PRESETS[materialOf(project).preset]?.label ?? "custom"}`;
    state.sheet.push({ label, project: JSON.parse(JSON.stringify(project)) });
    saveSheet();
    renderSheet();
  };
  const nameId = "sheetName";
  const name = el("input", { id: nameId, value: state.sheetName || "TrimSheet", maxLength: 60 });
  name.onchange = () => { state.sheetName = name.value; };
  const go = el("button", { className: "ghost wide", textContent: "Export sheet", disabled: !state.sheet.length }), out = el("p", { className: "hint", role: "status" });
  go.onclick = () => exportSheet(go, out, name.value);
  host.append(el("div", { className: "row wrap" }, add), el("div", { className: "field" }, el("label", { htmlFor: nameId, textContent: "Sheet name" }), name), go, out);
}

async function exportSheet(go, out, sheetName) {
  const rows = state.sheet;
  const S = Math.min(+$("size").value, 4096);
  const slots = rows.length <= 2 ? 2 : rows.length <= 4 ? 4 : 8, h = S / slots;
  const folder = safeName(sheetName);
  go.disabled = true;
  try {
    const names = ["BaseColor", "Normal", "Height", "Roughness", "AO", "ORM", "Metallic", "Opacity", "ColorMask", "ColorMask2", "ColorMask3", "Shade"];
    const used = new Set(names.filter((k) => !["Metallic", "ColorMask2", "ColorMask3"].includes(k)));
    const sheets = Object.fromEntries(names.map((k) => { const c = newCanvas(S, S); return [k, c]; }));
    const layout = [];
    for (let r = 0; r < rows.length; r++) {
      const pj = rows[r].project;
      out.textContent = `Baking row ${r + 1} of ${rows.length}…`;
      await Promise.all(pj.layers.map((l) => loadMotif(l.id)));
      const o = await runBake(bake.worker, h, true, pj);
      if (project.normalFormat === "opengl") for (let i = 1; i < o.nrm.length; i += 4) o.nrm[i] = 255 - o.nrm[i];
      const opaque = (px) => { const g = new Uint8ClampedArray(px.length); for (let i = 0; i < px.length; i += 4) { g[i] = g[i + 1] = g[i + 2] = px[i + 3]; g[i + 3] = 255; } return g; };
      const black = new Uint8ClampedArray(h * h * 4); for (let i = 3; i < black.length; i += 4) black[i] = 255;
      if (o.metal) used.add("Metallic");
      if (o.colormask2) used.add("ColorMask2");
      if (o.colormask3) used.add("ColorMask3");
      const px = { BaseColor: o.alb, Normal: o.nrm, Height: o.height, Roughness: o.rough, AO: o.ao, ORM: o.orm,
        Metallic: o.metal || black, Opacity: o.opacity || opaque(o.alb), ColorMask: o.colormask, ColorMask2: o.colormask2 || black, ColorMask3: o.colormask3 || black, Shade: o.shade };
      for (const k of names) {
        const tile = canvasOf(px[k], h);
        sheets[k].getContext("2d").drawImage(stripOf(tile, slots), 0, r * h);
      }
      layout.push({ row: r, label: rows[r].label, y: r * h, height: h, v0: r / slots, v1: (r + 1) / slots });
    }
    for (const k of names) {
      if (!used.has(k)) continue;
      out.textContent = `Writing ${k}…`;
      const res = await putExport(folder, `T_${folder}_${k}.png`, await blobOf(sheets[k]));
      if (!res.ok) throw new Error(`The server refused ${k}.`);
    }
    const meta = { size: S, rows: layout, slots, normal: project.normalFormat, note: "Each row tiles horizontally. v0 and v1 are the row's UV range, top down." };
    await putExport(folder, `${folder}_sheet.json`, JSON.stringify(meta, null, 1));
    out.textContent = `Saved a ${S} × ${S} sheet with ${rows.length} of ${slots} rows to exports/${folder}/.`;
  } catch (e) {
    out.textContent = "Sheet export failed: " + e.message.split("\n")[0];
  } finally {
    go.disabled = false;
  }
}

// ---- Working on the rug itself --------------------------------------------------------
// In the flat view a rug answers the pointer: hovering outlines the part under it (field,
// medallion, corners or a border), clicking picks that layer, and the edge of a border, the
// medallion or a corner piece can be dragged to resize it. A skein dropped on a part re-dyes the
// colour under the pointer. All measured in the rug's own units, as the engine draws it.
const RN = 1024; // the size the flat view renders the tile at
const rugPickable = () => !!project.rug?.on && !(project.rug.braid && !isRect()) && ["color", "lit", "3d"].includes(state.mode);
const rugLive = () => rugPickable() && state.mode === "color";
function rugPoint(cv, e) {
  const r = cv.getBoundingClientRect(), k = viewScale();
  const u = ((e.clientX - r.left) / r.width - (1 - k) / 2) / k, v = ((e.clientY - r.top) / r.height - (1 - k) / 2) / k;
  return { x: u * RN, y: v * RN, tol: (7 * RN) / (r.width * k) }; // tol: 7 screen pixels, in tile pixels
}
// The part of the rug at a point: { i: layer index, role, edge?: "outer" | "inner" | "size" }.
function rugHit(pt) {
  const R = { ...RUG_DEFAULTS, ...project.rug }, G = rugGeom(RN, RN, R);
  const dx = pt.x - G.cx, dy = pt.y - G.cy, t = pt.tol / G.rs;
  // How far in from the body's edge, as the rings measure it: 1 at the edge, 0 at the middle.
  const v = G.rect ? 1 - Math.min(G.bx - Math.abs(dx), G.by - Math.abs(dy)) / G.rs : Math.hypot(dx, dy) / G.rs;
  const inBody = G.rect ? Math.abs(dx) <= G.bx && Math.abs(dy) <= G.by : v <= 1;
  const rings = project.layers.filter((l) => l.role === "ring" && !l.hidden);
  const innerMost = rings.length ? Math.min(...rings.map((l) => { const g = { ...RING_DEFAULTS, ...l.ring }; return Math.min(g.inner, g.outer); })) : 1;
  let best = null;
  for (let i = project.layers.length - 1; i >= 0; i--) {
    const l = project.layers[i];
    if (l.hidden || !state.motifs.get(l.id)) continue;
    if (l.role === "ring") {
      const g = { ...RING_DEFAULTS, ...l.ring }, lo = Math.min(g.inner, g.outer), hi = Math.max(g.inner, g.outer);
      if (Math.abs(v - hi) <= t && hi < 0.999) return { i, role: "ring", edge: "outer", v };
      if (Math.abs(v - lo) <= t) return { i, role: "ring", edge: "inner", v };
      if (v >= lo && v <= hi && inBody) return { i, role: "ring", v };
    } else if (l.role === "centre") {
      const c = { ...CENTRE_DEFAULTS, ...l.centre }, st = G.rect ? Math.max(1, c.stretch || 1) : 1;
      const e = Math.hypot(dx / st, dy) / G.rs; // the medallion's own radius at this point
      if (Math.abs(e - c.size) <= t) return { i, role: "centre", edge: "size", v: e };
      if (e < c.size) return { i, role: "centre", v: e };
    } else if (l.role === "corner" && G.rect) {
      const c = { ...CORNER_DEFAULTS, ...l.corner }, inset = (1 - innerMost) * G.rs;
      const fx = G.bx - inset, fy = G.by - inset;
      if (Math.abs(dx) > fx + pt.tol || Math.abs(dy) > fy + pt.tol) continue;
      const e = Math.hypot(fx - Math.abs(dx), fy - Math.abs(dy)) / G.rs;
      if (Math.abs(e - c.size) <= t) return { i, role: "corner", edge: "size", v: e };
      if (e < c.size) return { i, role: "corner", v: e };
    } else if ((l.role || "field") === "field" && inBody && !best) best = { i, role: "field" };
    // Anything else (corner pieces left on a round rug, which it does not draw) is not hit.
  }
  return best;
}
// Outline a part on the flat view: dashed while hovering, the edge bolder when it can be dragged.
// A rug part picked on the canvas: say which, turn the Pattern book to the kind it is (borders
// for a border, motifs for a medallion or corners, patterns for a field) and show its pattern
// there, so the next pattern clicked in the book swaps it.
function showPick(i) {
  const hint = $("pickHint"), l = project.layers[i];
  if (!l || !rugPickable()) { hint.hidden = true; return; }
  const kind = state.motifs.get(l.id)?.kind;
  if (["cell", "stamp", "band"].includes(kind) && state.filter.kind !== kind && !state.filter.q) setKindFilter(kind);
  const nm = name(state.byId.get(baseId(l.id)) || { id: l.id });
  const close = el("button", { type: "button", textContent: "✕", title: "Hide", ariaLabel: "Hide" });
  close.onclick = () => { hint.hidden = true; if (state.mode !== "color") glHighlight(true); };
  hint.replaceChildren(el("b", { textContent: `${PART_NAMES[l.role] || "Layer"}: ${nm}` }), el("span", { textContent: "Click a pattern in the Pattern book to swap it" }), close);
  hint.hidden = false;
  requestAnimationFrame(() => $("library").querySelector(".card.on")?.scrollIntoView({ block: "nearest" }));
}

// tex: draw in the rug texture's own space (for Lit and 3D), not on the flat view's table.
function drawRugPart(ctx, px, hit, quiet = false, tex = false) {
  const R = { ...RUG_DEFAULTS, ...project.rug }, k = tex ? 1 : viewScale(), off = (px * (1 - k)) / 2, sc = (px * k) / RN;
  const G = rugGeom(RN, RN, R), l = project.layers[hit.i];
  if (!l) return;
  const css = getComputedStyle(document.documentElement), dpr = tex ? px / 560 : px / $("view").clientWidth;
  ctx.save();
  ctx.translate(off, off);
  ctx.scale(sc, sc);
  const lw = (w) => (w * dpr) / sc;
  const band = (val, keep) => { // the outline at ring value val
    if (!keep) ctx.beginPath();
    if (G.rect) { const d = (1 - val) * G.rs; ctx.rect(G.cx - G.bx + d, G.cy - G.by + d, 2 * (G.bx - d), 2 * (G.by - d)); }
    else ctx.arc(G.cx, G.cy, val * G.rs, 0, Math.PI * 2);
  };
  const paths = [];
  if (l.role === "ring") {
    const g = { ...RING_DEFAULTS, ...l.ring };
    paths.push([Math.max(g.inner, g.outer), hit.edge === "outer"], [Math.min(g.inner, g.outer), hit.edge === "inner"]);
  }
  const stroke = (bold) => {
    ctx.setLineDash(bold ? [] : [lw(6), lw(4)]);
    ctx.lineWidth = lw(bold ? 3 : 1.6);
    ctx.strokeStyle = "rgba(255,255,255,.9)";
    ctx.stroke();
    ctx.lineWidth = lw(bold ? 1.6 : 1);
    ctx.strokeStyle = css.getPropertyValue("--accent").trim() || "#a8322b";
    ctx.stroke();
  };
  const wash = (rule) => { if (quiet) return; ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fill(rule); };
  if (l.role === "ring") {
    ctx.beginPath(); band(paths[0][0], true); band(paths[1][0], true); wash("evenodd");
    for (const [val, bold] of paths) { band(val); stroke(bold); }
  }
  else if (l.role === "centre") {
    const c = { ...CENTRE_DEFAULTS, ...l.centre }, st = G.rect ? Math.max(1, c.stretch || 1) : 1, rad = c.size * G.rs;
    ctx.beginPath(); ctx.ellipse(G.cx, G.cy, rad * st, rad, 0, 0, Math.PI * 2); wash(); stroke(hit.edge === "size");
  } else if (l.role === "corner") {
    const c = { ...CORNER_DEFAULTS, ...l.corner };
    const rings = project.layers.filter((q) => q.role === "ring" && !q.hidden);
    const inner = rings.length ? Math.min(...rings.map((q) => { const g = { ...RING_DEFAULTS, ...q.ring }; return Math.min(g.inner, g.outer); })) : 1;
    const inset = (1 - inner) * G.rs, fx = G.bx - inset, fy = G.by - inset;
    ctx.save(); ctx.beginPath(); ctx.rect(G.cx - fx, G.cy - fy, 2 * fx, 2 * fy); ctx.clip();
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.arc(G.cx + sx * fx, G.cy + sy * fy, c.size * G.rs, 0, Math.PI * 2); wash(); stroke(hit.edge === "size"); }
    ctx.restore();
  } else {
    // The field: between the innermost border and the medallion (the whole body if there are none).
    const rings = project.layers.filter((q) => q.role === "ring" && !q.hidden);
    const out = rings.length ? Math.min(...rings.map((q) => { const g = { ...RING_DEFAULTS, ...q.ring }; return Math.min(g.inner, g.outer); })) : 1;
    const med = project.layers.find((q) => q.role === "centre" && !q.hidden);
    const c = med && { ...CENTRE_DEFAULTS, ...med.centre }, st = c && G.rect ? Math.max(1, c.stretch || 1) : 1;
    const hole = () => { if (c) { ctx.moveTo(G.cx + c.size * G.rs * st, G.cy); ctx.ellipse(G.cx, G.cy, c.size * G.rs * st, c.size * G.rs, 0, 0, Math.PI * 2); } };
    ctx.beginPath(); band(out, true); hole(); wash("evenodd");
    band(out); stroke(false);
    if (c) { ctx.beginPath(); hole(); stroke(false); }
  }
  ctx.restore();
}
// The resize cursor points across the edge under the pointer.
function edgeCursor(pt, hit) {
  const G = rugGeom(RN, RN, { ...RUG_DEFAULTS, ...project.rug });
  let dx = pt.x - G.cx, dy = pt.y - G.cy;
  if (hit.role === "corner") {
    const sx = Math.sign(dx) || 1, sy = Math.sign(dy) || 1;
    dx = Math.abs(dx) - G.bx; dy = Math.abs(dy) - G.by; dx *= sx; dy *= sy;
  }
  if (G.rect && hit.role === "ring") return G.bx - Math.abs(dx) < G.by - Math.abs(dy) ? "ew-resize" : "ns-resize";
  const a = ((Math.atan2(dy, dx) * 180) / Math.PI + 180) % 180;
  return a < 22.5 || a >= 157.5 ? "ew-resize" : a < 67.5 ? "nwse-resize" : a < 112.5 ? "ns-resize" : "nesw-resize";
}
// Lit and 3D: the picked part (dashed, while its hint shows) and the one under the pointer (washed
// and dashed), drawn into a texture laid over the rug's own. render: redraw the view now.
let hiCanvas = null;
function glHighlight(render) {
  if (!state.viewer) return;
  const hov = rugPickable() && state.mode !== "color" ? state.glHover : null;
  const act = rugPickable() && state.mode !== "color" && !$("pickHint").hidden ? state.activeLayer : null;
  if (!hov && act == null) { state.viewer.setHighlight(null); if (render) state.viewer.render(); return; }
  hiCanvas ??= newCanvas(RN, RN);
  const ctx = hiCanvas.getContext("2d");
  ctx.clearRect(0, 0, RN, RN);
  if (act != null && project.layers[act]) drawRugPart(ctx, RN, { i: act, role: project.layers[act].role }, true, true);
  if (hov && hov.i !== act) drawRugPart(ctx, RN, hov, false, true);
  else if (hov) drawRugPart(ctx, RN, hov, false, true);
  state.viewer.setHighlight(hiCanvas);
  if (render) state.viewer.render();
}
const PART_NAMES = { field: "Field", centre: "Medallion", corner: "Corners", ring: "Border", whole: "Whole rug" };
function partTip(hit) {
  if (!hit) return "";
  const l = project.layers[hit.i], nm = name(state.byId.get(baseId(l.id)) || { id: l.id });
  if (hit.edge) return `Drag to resize the ${hit.role === "ring" ? "border" : hit.role === "centre" ? "medallion" : "corners"}`;
  return `${PART_NAMES[hit.role] || "Layer"}: ${nm}. Click to pick it.`;
}
// Re-dye: the colour under the point, among the ground and the colours of the hit layer's set,
// takes the dropped skein's colour.
function dyeAt(pt, from) {
  const hit = rugLive() ? rugHit(pt) : null;
  if (!state.tile) return;
  const x = Math.round(pt.x), y = Math.round(pt.y);
  if (x < 0 || y < 0 || x >= RN || y >= RN) return;
  const d = state.tile.getContext("2d").getImageData(x, y, 1, 1).data;
  if (d[3] < 128) return; // off the rug
  const set = hit ? project.layers[hit.i]?.set || 0 : 0;
  const cand = [0, 1 + 3 * set, 2 + 3 * set, 3 + 3 * set].filter((q) => q < project.palette.length);
  const rgb = (h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16));
  const dist = (q) => { const c = rgb(project.palette[q]); return (c[0] - d[0]) ** 2 + (c[1] - d[1]) ** 2 + (c[2] - d[2]) ** 2; };
  const to = cand.reduce((a, b) => (dist(b) < dist(a) ? b : a));
  if (to === from || project.palette[to] === project.palette[from]) return;
  const col = project.palette[from];
  mutate(() => { project.palette[to] = col; state.paletteName = null; }, true);
}

// ---- Canvas drag ------------------------------------------------------------------

function wireDrag() {
  const cv = $("view");
  let last = null;
  let resize = null; // { i, role, edge } while dragging an edge of the rug
  const hover = (e) => {
    const hit = rugLive() ? rugHit(rugPoint(cv, e)) : null;
    const key = hit ? `${hit.i}:${hit.edge || ""}` : "";
    if (key !== (state.hoverKey || "")) { state.hoverKey = key; state.hoverPart = hit; paintView(); }
    cv.style.cursor = hit?.edge ? edgeCursor(rugPoint(cv, e), hit) : hit ? "pointer" : "";
    cv.title = partTip(hit);
    return hit;
  };
  cv.onpointerleave = () => {
    if (!last && state.hoverPart) { state.hoverPart = null; state.hoverKey = ""; cv.style.cursor = ""; paintView(); } };
  cv.onpointerdown = (e) => {
    const hit = rugLive() ? rugHit(rugPoint(cv, e)) : null;
    if (hit && hit.i !== state.activeLayer) { state.activeLayer = hit.i; renderPanels(); }
    if (hit && !hit.edge) showPick(hit.i);
    const l = project.layers[state.activeLayer];
    if (!l) return;
    cv.setPointerCapture(e.pointerId);
    cv.classList.add("drag");
    last = [e.clientX, e.clientY];
    state.liveDrag = !!realInfo();
    resize = hit?.edge ? { ...hit, linked: [] } : null;
    if (resize?.role === "ring") {
      // Borders that meet at this edge move with it, so no gap opens and none overlaps.
      const g = { ...RING_DEFAULTS, ...l.ring }, at = resize.edge === "outer" ? Math.max(g.inner, g.outer) : Math.min(g.inner, g.outer);
      project.layers.forEach((q, i) => {
        if (i === resize.i || q.role !== "ring" || q.hidden) return;
        const h = { ...RING_DEFAULTS, ...q.ring };
        if (Math.abs(Math.min(h.inner, h.outer) - at) < 0.006) resize.linked.push([i, "inner"]);
        else if (Math.abs(Math.max(h.inner, h.outer) - at) < 0.006) resize.linked.push([i, "outer"]);
      });
    }
    pushHistory();
  };
  cv.onpointermove = (e) => {
    if (!last) { hover(e); return; }
    if (resize) {
      const l = project.layers[resize.i], pt = rugPoint(cv, e);
      const R = { ...RUG_DEFAULTS, ...project.rug }, G = rugGeom(RN, RN, R);
      const dx = pt.x - G.cx, dy = pt.y - G.cy;
      const clamp = (v, a, b) => Math.round(Math.max(a, Math.min(b, v)) * 1000) / 1000;
      if (resize.role === "ring") {
        const v = G.rect ? 1 - Math.min(G.bx - Math.abs(dx), G.by - Math.abs(dy)) / G.rs : Math.hypot(dx, dy) / G.rs;
        // The edge stays between the far edges of every border it moves.
        const all = [[resize.i, resize.edge], ...resize.linked];
        let min = 0, max = 1;
        for (const [i, edge] of all) {
          const g = { ...RING_DEFAULTS, ...project.layers[i].ring };
          if (edge === "outer") min = Math.max(min, Math.min(g.inner, g.outer) + 0.01);
          else max = Math.min(max, Math.max(g.inner, g.outer) - 0.01);
        }
        const val = clamp(v, min, max);
        for (const [i, edge] of all) {
          const q = project.layers[i], g = { ...RING_DEFAULTS, ...q.ring }, lo = Math.min(g.inner, g.outer), hi = Math.max(g.inner, g.outer);
          q.ring = edge === "outer" ? { ...q.ring, outer: val, inner: lo } : { ...q.ring, inner: val, outer: hi };
        }
      } else if (resize.role === "centre") {
        const c = { ...CENTRE_DEFAULTS, ...l.centre }, st = G.rect ? Math.max(1, c.stretch || 1) : 1;
        l.centre = { ...l.centre, size: clamp(Math.hypot(dx / st, dy) / G.rs, 0.05, 1.3) };
      } else if (resize.role === "corner") {
        const rings = project.layers.filter((q) => q.role === "ring" && !q.hidden);
        const inner = rings.length ? Math.min(...rings.map((q) => { const g = { ...RING_DEFAULTS, ...q.ring }; return Math.min(g.inner, g.outer); })) : 1;
        const inset = (1 - inner) * G.rs;
        l.corner = { ...l.corner, size: clamp(Math.hypot(G.bx - inset - Math.abs(dx), G.by - inset - Math.abs(dy)) / G.rs, 0.05, 1.2) };
      }
      state.hoverPart = resize;
      schedule();
      return;
    }
    const l = project.layers[state.activeLayer];
    const m = state.motifs.get(l.id);
    const tilePx = (cv.clientWidth * viewScale()) / (isDecal() ? 1 : state.repeat);
    const dx = (e.clientX - last[0]) / tilePx, dy = (e.clientY - last[1]) / tilePx;
    last = [e.clientX, e.clientY];
    const wrap = (v) => ((v % 1) + 1) % 1;
    if (m.kind === "stamp") {
      const { nx, ny } = layoutInfo(project.layout, project.density);
      l.x = wrap(l.x + dx * nx);
      l.y = wrap(l.y + dy * ny);
    } else {
      l.x = wrap(l.x + (m.kind === "band" ? dx * l.n : dx * l.n));
      if (m.kind === "band") l.y = wrap(l.y + dy * l.rows);
      else l.y = wrap(l.y + dy * Math.max(1, Math.round(l.n / (m.h / 1000))));
    }
    schedule();
  };
  const end = () => {
    if (last) { last = null; resize = null; cv.classList.remove("drag"); renderLayerControls(); persist(); if (state.liveDrag) { state.liveDrag = false; schedule(); } }
  };
  // Skeins dropped on the view re-dye the colour under the pointer.
  cv.ondragover = (e) => { if (e.dataTransfer.types.includes("text/x-yarn")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; hover(e); } };
  cv.ondrop = (e) => {
    const from = +e.dataTransfer.getData("text/x-yarn");
    if (!Number.isInteger(from) || state.mode !== "color") return;
    e.preventDefault();
    const pt = rugPoint(cv, e);
    if (!isDecal()) { const r = state.repeat, w = (q) => ((((q * r) / RN) % 1) + 1) % 1 * RN; pt.x = w(pt.x); pt.y = w(pt.y); } // a point on one tile
    dyeAt(pt, from);
  };
  cv.onpointerup = end;
  cv.onpointercancel = end;
  // Scroll: resize the active layer (repeats for tiles and borders); Shift turns a motif;
  // Alt changes the line weight. One undo step per burst of scrolling.
  let wheelAt = 0, wheelSync = 0;
  cv.addEventListener("wheel", (e) => {
    const l = project.layers[state.activeLayer];
    const m = l && state.motifs.get(l.id);
    if (!m) return;
    e.preventDefault();
    if (performance.now() - wheelAt > 600) pushHistory();
    wheelAt = performance.now();
    const dir = Math.sign(e.deltaY || e.deltaX) * -1;
    if (!dir) return;
    if (e.altKey) {
      const w = Math.max(-12, Math.min(30, (l.weight || 0) + dir));
      if (w) l.weight = w; else delete l.weight;
    } else if (m.kind === "stamp") {
      if (e.shiftKey) l.rot = ((l.rot + dir * 5 + 540) % 360) - 180;
      else l.scale = Math.max(0.05, Math.min(1.6, +(l.scale * (dir > 0 ? 1.06 : 1 / 1.06)).toFixed(3)));
    } else {
      l.n = Math.max(1, Math.min(16, l.n - dir));
    }
    schedule();
    clearTimeout(wheelSync);
    wheelSync = setTimeout(() => { renderLayerControls(); persist(); }, 250);
  }, { passive: false });
  cv.ondblclick = () => newSeed();
}

// New random layout for the active layer, when it is a generated pattern with a seed.
async function newSeed() {
  const l = project.layers[state.activeLayer];
  const c = l && genOf(l.id);
  if (!c || state.genDown) return;
  const vals = paramsOf(l.id);
  if (c.params.some(([k]) => k === "seed")) vals.seed = 1 + Math.floor(Math.random() * 999);
  else Object.assign(vals, randomParams(c, vals, 0.5));
  const id = variantId(c.id, vals);
  await loadMotif(id);
  if (!project.layers.includes(l)) return;
  mutate(() => { l.id = id; }, true);
}

// Studio keys (not while typing): R Randomize, S new seed, arrows nudge the active layer
// (Shift: further), [ and ] pick the layer below or above, + and - resize it.
function wireKeys() {
  document.addEventListener("keydown", (e) => {
    if ($("studio").hidden || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.("input,select,textarea,[contenteditable]")) return;
    const l = project.layers[state.activeLayer];
    const m = l && state.motifs.get(l.id);
    const k = e.key;
    if (k === "?") { e.preventDefault(); $("keysDialog").showModal(); return; }
    if (k === "r" || k === "R") { e.preventDefault(); $("randomize").click(); return; }
    if (k === "s" || k === "S") { e.preventDefault(); newSeed(); return; }
    if (k === "[" || k === "]") {
      e.preventDefault();
      state.activeLayer = Math.max(0, Math.min(project.layers.length - 1, state.activeLayer + (k === "]" ? 1 : -1)));
      renderPanels();
      return;
    }
    if (!m) return;
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[k]) {
      e.preventDefault();
      const d = e.shiftKey ? 0.05 : 0.01, w = (v) => ((v % 1) + 1) % 1;
      mutate(() => { l.x = w(l.x + arrows[k][0] * d); l.y = w(l.y + arrows[k][1] * d); });
      renderLayerControls();
      return;
    }
    if (k === "+" || k === "=" || k === "-" || k === "_") {
      e.preventDefault();
      const up = k === "+" || k === "=";
      mutate(() => {
        if (m.kind === "stamp") l.scale = Math.max(0.05, Math.min(1.6, +(l.scale * (up ? 1.08 : 1 / 1.08)).toFixed(3)));
        else l.n = Math.max(1, Math.min(16, l.n + (up ? -1 : 1)));
      });
      renderLayerControls();
    }
  });
}

// ---- Shape Lab ----------------------------------------------------------------------
// One generated pattern at a time, large, with its own controls: drag the sliders or drag on
// the pattern itself, flip through with the arrow keys, shuffle with Space, then use it.

const lab = { id: "", src: "new", family: "", q: "", zoom: 3, ink: false, busy: false, want: "", vars: [] };
// The live designs (shapes.js) drawn right here in the browser, beside the library's patterns
// that the server rebuilds.
const LIVE = SHAPES.map((s) => ({ id: "live_" + s.id, name: s.name, family: s.cat, kind: s.kind, w: 1000, h: 1000, params: s.params, live: s.id, about: s.about }));
const labPool = () => (lab.src === "new" ? LIVE : approved().filter((c) => c.params?.length));
function labList() {
  const needle = lab.q.trim().toLowerCase();
  return labPool().filter((c) => (!lab.family || c.family === lab.family)
    && (!needle || (c.name || name(c)).toLowerCase().includes(needle) || c.family.toLowerCase().includes(needle)));
}
// A live design as an image in the lab's colours. Kept for a while, so flipping back is instant.
const liveCache = new Map();
function labColours() {
  const g = project.palette[0] || "#efe6d6", k = project.palette[1] || "#2b2b2b";
  return lab.ink ? { ink: g, paper: k } : { ink: k, paper: g };
}
function liveUrl(id) {
  const c = genOf(id), C = labColours(), key = id + "|" + C.ink + C.paper;
  let u = liveCache.get(key);
  if (u) { liveCache.delete(key); liveCache.set(key, u); return u; }
  u = URL.createObjectURL(new Blob([shapeSVG(c.live, paramsOf(id), C)], { type: "image/svg+xml" }));
  liveCache.set(key, u);
  if (liveCache.size > 240) { const [k0, u0] = liveCache.entries().next().value; liveCache.delete(k0); URL.revokeObjectURL(u0); }
  return u;
}
const labName = (c) => c.name || name(c);

function openLab(id) {
  if (id && genOf(id)) { lab.id = id; lab.src = genOf(id).live ? "new" : "library"; lab.family = ""; }
  if (lab.id && !!genOf(lab.id)?.live !== (lab.src === "new")) lab.id = "";
  if (!lab.id || !genOf(lab.id)) {
    const cur = project.layers[state.activeLayer]?.id;
    lab.id = lab.src === "library" && cur && genOf(cur) ? cur : (labList()[0]?.id || labPool()[0]?.id || "");
  }
  setView("lab");
}

function renderLab() {
  const host = $("lab");
  if (!lab.id) { host.replaceChildren(el("p", { className: "hint", textContent: "No generated patterns are approved yet." })); return; }
  const c = genOf(lab.id);
  // Left: every pattern with its own controls.
  const fams = [...new Set(labPool().map((x) => x.family))].sort();
  const famSel = el("select", { ariaLabel: "Family" }, el("option", { value: "", textContent: "All families" }),
    ...fams.map((f) => el("option", { value: f, textContent: f, selected: f === lab.family })));
  famSel.onchange = () => { lab.family = famSel.value; fillList(); };
  const search = el("input", { type: "search", placeholder: "Find a shape", value: lab.q, ariaLabel: "Find a shape" });
  search.oninput = () => { lab.q = search.value; fillList(); };
  const grid = el("div", { className: "libgrid labgrid" });
  const src = el("div", { className: "seg wide" });
  for (const [k, label, tip] of [["new", "Designs", "Live generative designs, drawn as you drag"], ["library", "Library", "The library's generated patterns, rebuilt by the server"]]) {
    const b = el("button", { className: lab.src === k ? "on" : "", textContent: label, title: tip, type: "button" });
    b.onclick = () => { if (lab.src === k) return; lab.src = k; lab.family = ""; lab.q = ""; lab.id = labPool()[0]?.id || ""; lab.vars = []; renderLab(); };
    src.append(b);
  }
  const count = el("span", { className: "n" });
  const fillList = () => {
    const list = labList();
    count.textContent = list.length;
    grid.replaceChildren(...list.map((x) => {
      const b = el("button", { className: "card" + (x.id === baseId(lab.id) ? " on" : ""), type: "button", title: `${labName(x)} · ${x.family}` },
        el("img", { src: x.live ? liveUrl(x.id) : `/data/svg/${x.id}.svg`, alt: labName(x), loading: "lazy" }));
      if (x.live) b.classList.add("live");
      b.onclick = () => labGo(x.id);
      return b;
    }));
  };
  const left = el("aside", { className: "panel left lableft" },
    el("div", { className: "row" }, el("h2", { textContent: "Shapes" }), count), src, search, famSel, grid);
  fillList();

  // Centre: the pattern, large and repeating, in the design's own colours.
  const art = el("div", { className: "labart", id: "labArt" }, el("div", { className: "labink", id: "labInk" }));
  const hud = el("div", { className: "labhud", id: "labHud" });
  const stage = el("div", { className: "labstage", id: "labStage", tabIndex: 0, title: "Drag to change the shape · scroll to zoom" }, art, hud);
  const list = labList(), at = list.findIndex((x) => x.id === c.id);
  const nav = (d) => { if (list.length) labGo(list[(at + d + list.length) % list.length].id); };
  const prev = el("button", { className: "ghost small", textContent: "←", title: "Previous shape (←)", ariaLabel: "Previous shape" });
  const next = el("button", { className: "ghost small", textContent: "→", title: "Next shape (→)", ariaLabel: "Next shape" });
  prev.onclick = () => nav(-1); next.onclick = () => nav(1);
  const head = el("div", { className: "labhead" },
    el("div", {}, el("h1", { textContent: labName(c) }),
      el("p", { className: "hint", textContent: `${c.about ? c.about + " " : ""}${c.family} · ${{ cell: "seamless tile", stamp: "motif", band: "border" }[c.kind] || c.kind} · ${c.params.length} control${c.params.length > 1 ? "s" : ""}` })),
    el("div", { className: "labnav" }, prev, el("span", { className: "pill", textContent: `${at + 1} / ${list.length}` }), next));
  const strip = el("div", { className: "labvars", id: "labVars" });
  const centre = el("section", { className: "labcentre" }, head, stage, strip);

  // Right: this pattern's own controls.
  const right = el("aside", { className: "panel right labright" });
  const vals = paramsOf(lab.id);
  const ctl = el("div", { className: "shape" });
  const status = el("span", { className: "hint inline", role: "status", id: "labStatus" });
  ctl.append(el("div", { className: "row" }, el("h3", { textContent: "Controls" }), status));
  const outs = {};
  for (const [k, label, lo, hi, step] of c.params) {
    if (k === "seed") continue;
    const dp = String(step).split(".")[1]?.length || 0;
    const out = el("output", { textContent: (+vals[k]).toFixed(dp) });
    const input = el("input", { type: "range", min: lo, max: hi, step, value: vals[k], ariaLabel: label });
    input.oninput = () => { vals[k] = +input.value; out.textContent = (+input.value).toFixed(dp); labBuild(vals); };
    outs[k] = { input, out, dp };
    ctl.append(el("div", { className: "slider" }, el("label", { textContent: label }), input, out));
  }
  const btns = el("div", { className: "btnrow" });
  const btn = (text, title, fn, cls = "ghost small") => { const b = el("button", { className: cls, textContent: text, title, type: "button" }); b.onclick = fn; btns.append(b); return b; };
  if (c.params.some(([k]) => k === "seed")) btn("New layout", "Deal a new random layout (S)", () => labSeed());
  btn("Shuffle", "Every control at random (Space)", () => labShuffle(1));
  btn("Nudge", "Small changes round these settings (N)", () => labShuffle(0.3));
  btn("Reset", "Back to how the pattern comes (0)", () => labSet({}));
  ctl.append(btns);
  const swap = el("button", { className: "ghost small", textContent: "Swap colours", type: "button", title: "Ink on ground, or ground on ink (C)" });
  swap.onclick = () => { lab.ink = !lab.ink; labPaint(); };
  const zoomOut = el("output", { textContent: `${lab.zoom}×` });
  const zoom = el("input", { type: "range", min: 1, max: 8, step: 1, value: lab.zoom, ariaLabel: "Repeats" });
  zoom.oninput = () => { lab.zoom = +zoom.value; zoomOut.textContent = `${lab.zoom}×`; labPaint(); };
  const view = el("div", { className: "shape" }, el("h3", { textContent: "View" }),
    el("div", { className: "slider" }, el("label", { textContent: "Repeats" }), zoom, zoomOut), el("div", { className: "btnrow" }, swap));
  const use = el("button", { className: "primary wide", textContent: "Use in my design", type: "button", title: "Put this pattern, as set here, on the current layer (Enter)" });
  use.onclick = () => labUse();
  const more = el("button", { className: "ghost small wide", textContent: "Six more like this", type: "button", title: "Variations round these settings (V)" });
  more.onclick = () => labVariations();
  const keys = el("p", { className: "hint", innerHTML: "Drag on the pattern: across changes <b>" + (c.params.filter(([k]) => k !== "seed")[0]?.[1] || "—")
    + "</b>, up and down <b>" + (c.params.filter(([k]) => k !== "seed")[1]?.[1] || "—") + "</b>. Scroll to zoom.<br><kbd>←</kbd> <kbd>→</kbd> shapes · <kbd>Space</kbd> shuffle · <kbd>S</kbd> new layout · <kbd>V</kbd> variations · <kbd>Enter</kbd> use" });
  right.append(ctl, el("div", { className: "shape" }, more), view, use, keys);
  lab.outs = outs;
  host.replaceChildren(left, centre, right);
  wireLabStage(stage, c);
  labPaint();
  labFillVars();
  grid.querySelector(".card.on")?.scrollIntoView({ block: "nearest" });
}

// Move to another pattern, at its library settings.
function labGo(id) { lab.id = id; lab.vars = []; renderLab(); }

// Ask for a rebuild. One build at a time; while one runs, only the latest wish is kept, so
// dragging stays live instead of queueing up.
function labBuild(values) {
  lab.want = variantId(lab.id, values);
  if (genOf(lab.id)?.live) {
    // Drawn here in a few milliseconds: show it on the next frame.
    if (lab.frame) return;
    lab.frame = requestAnimationFrame(() => { lab.frame = 0; lab.id = lab.want; labPaint(); });
    return;
  }
  if (lab.busy) return;
  const step = async () => {
    const id = lab.want;
    lab.busy = true;
    const st = $("labStatus");
    const slow = setTimeout(() => { if (st) st.textContent = "Building…"; }, 250);
    try { await loadMotif(id); } finally { clearTimeout(slow); lab.busy = false; }
    if (!genOf(id) || baseId(id) !== baseId(lab.id)) return;
    lab.id = id;
    if ($("labStatus")) $("labStatus").textContent = "";
    labPaint();
    if (lab.want !== id) step();
  };
  step();
}

// Set several controls at once (shuffle, reset), moving the sliders with them.
function labSet(values) {
  const c = genOf(lab.id), vals = {};
  for (const [k, , , , , d] of c.params) vals[k] = values[k] ?? d;
  for (const [k, o] of Object.entries(lab.outs || {})) { o.input.value = vals[k]; o.out.textContent = (+vals[k]).toFixed(o.dp); }
  labBuild(vals);
}
const labShuffle = (amt) => { const c = genOf(lab.id); labSet(randomParams(c, paramsOf(lab.want || lab.id), amt)); };
const labSeed = () => { const c = genOf(lab.id); if (c.params.some(([k]) => k === "seed")) labSet({ ...paramsOf(lab.want || lab.id), seed: 1 + Math.floor(Math.random() * 999) }); };

function labPaint() {
  const art = $("labArt"), c = genOf(lab.id);
  if (!art || !c) return;
  const ground = project.palette[0] || "#efe6d6", ink = project.palette[1] || "#2b2b2b";
  const url = `url("${thumbOf(lab.id)}")`, ar = c.h / c.w;
  const inkEl = $("labInk");
  if (c.live) {
    // A live design comes already in colour: paper and ink are drawn into it.
    const C = labColours(), S = art.parentElement.clientWidth || 600, H = art.parentElement.clientHeight || 600;
    const w = c.kind === "cell" ? Math.max(S, H) / lab.zoom : Math.min(S, H) * (lab.zoom === 1 ? 0.9 : 1 / lab.zoom);
    art.style.background = `${C.paper} url("${liveUrl(lab.id)}") center / ${w}px ${w}px ${c.kind === "cell" || lab.zoom > 1 ? "repeat" : "no-repeat"}`;
    inkEl.style.background = "none";
    for (const p of ["mask", "webkitMask"]) inkEl.style[p + "Image"] = "none";
    return;
  }
  art.style.background = lab.ink ? ink : ground;
  inkEl.style.background = lab.ink ? ground : ink;
  const S = art.parentElement.clientWidth || 600, H = art.parentElement.clientHeight || 600;
  let size;
  if (c.kind === "cell") { const w = Math.max(S, H) / lab.zoom; size = `${w}px ${w * ar}px`; }
  else if (c.kind === "band") { const w = S / lab.zoom; size = `${w}px ${w * ar}px`; }
  else { const w = Math.min(S, H) * (lab.zoom === 1 ? 0.8 : 1 / lab.zoom); size = `${w}px ${w * ar}px`; }
  // A border runs across in a few spaced rows, as it would edge several pieces.
  const rows = c.kind === "band" ? Math.min(5, Math.max(1, Math.ceil(lab.zoom / 2) * 2 - 1)) : 1;
  const all = (v) => Array(rows).fill(v).join(", ");
  const pos = rows > 1 ? Array.from({ length: rows }, (_, i) => `center ${((i + 0.5) / rows) * 100}%`).join(", ") : "center";
  const repeat = c.kind === "cell" ? "repeat" : c.kind === "band" ? "repeat-x" : lab.zoom === 1 ? "no-repeat" : "repeat";
  for (const p of ["mask", "webkitMask"]) {
    inkEl.style[p + "Image"] = all(url); inkEl.style[p + "Size"] = all(size); inkEl.style[p + "Repeat"] = all(repeat); inkEl.style[p + "Position"] = pos;
  }
}

// Drag on the pattern: across moves the first control, up and down the second.
function wireLabStage(stage, c) {
  const ks = c.params.filter(([k]) => k !== "seed").slice(0, 2);
  const hud = $("labHud");
  let start = null;
  const show = (vals) => { hud.textContent = ks.map(([k, label, , , step]) => `${label} ${(+vals[k]).toFixed(String(step).split(".")[1]?.length || 0)}`).join("   ·   "); };
  stage.onpointerdown = (e) => {
    if (!ks.length || e.button !== 0) return;
    stage.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, vals: paramsOf(lab.want || lab.id), w: stage.clientWidth, h: stage.clientHeight };
    stage.classList.add("drag"); show(start.vals);
  };
  stage.onpointermove = (e) => {
    if (!start) return;
    const vals = { ...start.vals };
    ks.forEach(([k, , lo, hi, step], i) => {
      const d = i ? (start.y - e.clientY) / start.h : (e.clientX - start.x) / start.w;
      vals[k] = snap(start.vals[k] + d * (hi - lo) * 1.2, lo, hi, step);
    });
    for (const [k] of ks) { const o = lab.outs[k]; if (o) { o.input.value = vals[k]; o.out.textContent = (+vals[k]).toFixed(o.dp); } }
    show(vals);
    labBuild(vals);
  };
  stage.onpointerup = stage.onpointercancel = () => { start = null; stage.classList.remove("drag"); };
  stage.onwheel = (e) => { e.preventDefault(); lab.zoom = Math.max(1, Math.min(8, lab.zoom + (e.deltaY > 0 ? 1 : -1))); labPaint(); };
}

function labVariations() {
  const c = genOf(lab.id), cur = paramsOf(lab.want || lab.id);
  lab.vars = [...new Set(Array.from({ length: 6 }, (_, i) => variantId(c.id, randomParams(c, cur, i < 3 ? 0.3 : 0.75))))];
  labFillVars();
}
function labFillVars() {
  const strip = $("labVars");
  if (!strip) return;
  strip.replaceChildren(...lab.vars.map((id) => {
    const b = el("button", { className: "var", type: "button", title: "Take this one" }, el("span", { className: "spin", textContent: "…" }));
    b.onclick = () => labSet(paramsOf(id));
    if (genOf(id)?.live) {
      b.style.background = `url("${liveUrl(id)}") center / cover`;
      b.replaceChildren();
      return b;
    }
    loadMotif(id).then(() => {
      // In the stage's colours, so the strip reads as takes on what is above it.
      const ground = project.palette[0] || "#efe6d6", ink = project.palette[1] || "#2b2b2b", u = `url("${thumbOf(id)}") center / contain no-repeat`;
      const t = el("div", { className: "labthumb" });
      t.style.background = lab.ink ? ground : ink; t.style.mask = u; t.style.webkitMask = u;
      b.style.background = lab.ink ? ink : ground;
      b.replaceChildren(t);
    });
    b.onclick = () => labSet(paramsOf(id));
    return b;
  }));
}

async function labUse() {
  const id = lab.want && baseId(lab.want) === baseId(lab.id) ? lab.want : lab.id;
  if (genOf(id)?.live) { await liveUse(id); return; }
  await loadMotif(id);
  setView("studio");
  await setLayerMotif(id);
}

// A live design goes into the design the way imported artwork does: drawn black on white at
// full size, traced by the server into shapes, added to Mine and put on the current layer.
async function liveUse(id) {
  const c = genOf(id), st = $("labStatus");
  if (lab.importing) return;
  lab.importing = true;
  if (st) st.textContent = "Adding to your library…";
  try {
    const url = URL.createObjectURL(new Blob([shapeSVG(c.live, paramsOf(id))], { type: "image/svg+xml" }));
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("could not draw it")); i.src = url; });
    const N = c.kind === "cell" ? 2048 : 1600, cv = newCanvas(N, N), x = cv.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, N, N); x.drawImage(img, 0, 0, N, N);
    URL.revokeObjectURL(url);
    const q = new URLSearchParams({ name: c.name, mode: c.kind === "cell" ? "tile" : "motif", colours: "1", sharp: "1" });
    const res = await fetch(`/api/import?${q}`, { method: "POST", body: await blobOf(cv) });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || "The server refused it.");
    const e = j.entry;
    state.catalog.unshift(e);
    state.byId.set(e.id, e);
    state.review[e.id] = { status: "approved", name: e.name };
    await loadMotif(e.id);
    if (st) st.textContent = "";
    setView("studio");
    setKindFilter("mine");
    await setLayerMotif(e.id);
  } catch (err) {
    if (st) st.textContent = "Could not add it: " + err.message;
  } finally {
    lab.importing = false;
  }
}

function wireLabKeys() {
  document.addEventListener("keydown", (e) => {
    if ($("lab").hidden || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.("input[type=search],input[type=text],select,textarea,[contenteditable]")) return;
    const k = e.key, list = labList(), at = list.findIndex((x) => x.id === baseId(lab.id));
    const go = (d) => list.length && labGo(list[(at + d + list.length) % list.length].id);
    const acts = {
      ArrowRight: () => go(1), ArrowLeft: () => go(-1), " ": () => labShuffle(1), s: () => labSeed(), S: () => labSeed(),
      n: () => labShuffle(0.3), N: () => labShuffle(0.3), v: () => labVariations(), V: () => labVariations(),
      c: () => { lab.ink = !lab.ink; labPaint(); }, C: () => { lab.ink = !lab.ink; labPaint(); }, 0: () => labSet({}), Enter: () => labUse(),
    };
    if (e.target.matches?.("input[type=range]") && (k === "ArrowLeft" || k === "ArrowRight")) return;
    if (acts[k]) { e.preventDefault(); acts[k](); }
  });
  window.addEventListener("resize", () => { if (!$("lab").hidden) labPaint(); });
}

// ---- Review -----------------------------------------------------------------------

const PAGE = 96;
function reviewItems() {
  const s = $("rStatus").value, k = $("rKind").value, f = $("rFamily").value, sens = $("rSensitive").checked;
  return state.catalog.filter((c) => {
    if ((c.kind === "cell" && !c.book) || c.flags?.includes("generated")) return false;
    if (c.flags.includes("sensitive") && !sens) return false;
    const st = state.review[c.id]?.status || "pending";
    return (!s || st === s) && (!k || c.kind === k) && (!f || c.family === f);
  });
}

function renderReview() {
  const items = reviewItems();
  const pages = Math.max(1, Math.ceil(items.length / PAGE));
  state.rPage = Math.min(state.rPage, pages - 1);
  const slice = items.slice(state.rPage * PAGE, (state.rPage + 1) * PAGE);
  $("rInfo").textContent = `${items.length} motifs · page ${state.rPage + 1} of ${pages}`;
  $("rPrev").disabled = state.rPage === 0;
  $("rNext").disabled = state.rPage >= pages - 1;
  $("rGrid").replaceChildren(...slice.map((c) => {
    const st = state.review[c.id]?.status || "pending";
    const card = el("article", { className: "rcard " + st, tabIndex: 0 });
    card.dataset.id = c.id;
    const img = el("div", { className: "rimg" },
      el("img", { src: `/data/svg/${c.id}.svg`, alt: "Traced motif", loading: "lazy" }),
      el("img", { className: "scan", src: `/data/crops/${c.id}.jpg`, alt: "Original scan", loading: "lazy" }));
    const flag = c.flags.filter((f) => f !== "figurative");
    const meta = el("div", { className: "rmeta" }, `p.${c.page} · ${c.kind} · `, el("span", { textContent: c.family }));
    if (flag.length) meta.prepend(el("span", { className: "flag", textContent: flag.join(" ") + " · " }));
    const a = el("button", { className: "ghost", textContent: st === "approved" ? "Approved" : "Approve" });
    const r = el("button", { className: "ghost", textContent: st === "rejected" ? "Rejected" : "Reject" });
    a.onclick = () => setStatus(c.id, st === "approved" ? "pending" : "approved");
    r.onclick = () => setStatus(c.id, st === "rejected" ? "pending" : "rejected");
    card.append(img, meta, el("div", { className: "ract" }, a, r));
    return card;
  }));
  updatePending();
}

function updatePending() {
  const n = state.catalog.filter((c) => c.kind !== "cell" && !c.flags.includes("sensitive") && !state.review[c.id]?.status).length;
  $("pendingCount").textContent = n ? n.toLocaleString() : "";
}

async function setStatus(id, status) {
  await fetch("/api/review", { method: "POST", body: JSON.stringify({ ids: [id], status }) });
  if (status === "pending") delete state.review[id];
  else state.review[id] = { ...state.review[id], status };
  renderReview();
}

// ---- Boot -------------------------------------------------------------------------

const VIEW_CLASS = { studio: "studio", review: "review" };
function setView(v) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.view === v));
  $("studio").hidden = v !== "studio";
  $("makeKind").hidden = v !== "studio";
  $("review").hidden = v !== "review";
  $("lab").hidden = v !== "lab";
  $("showroom").hidden = v !== "showroom";
  openShowroom(v === "showroom");
  if (v === "review") renderReview();
  else if (v === "showroom") return;
  else if (v === "lab") { renderLab(); requestAnimationFrame(labPaint); }
  else { renderLibrary(); requestAnimationFrame(paintView); }
}

function segmented(id, attr, apply) {
  const host = $(id);
  host.querySelectorAll("button").forEach((b) => {
    b.onclick = () => {
      host.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      apply(b.dataset[attr]);
    };
  });
}

function defaultProject() {
  const L = LAYOUTS.hexgrid;
  return {
    name: "Rosette_Hex", layout: "hexgrid", density: 2, palette: PALETTES[1].slice(1), normalStrength: 1, normalFormat: "directx",
    layers: [{ id: "p0045_009", ...DEFAULTS.stamp, x: L.pos[0], y: L.pos[1], scale: L.scale }],
  };
}

async function boot() {
  const [cands, cells, review, user] = await Promise.all([
    fetch("/data/candidates.json").then((r) => r.json()),
    fetch("/data/cells.json").then((r) => r.json()),
    fetch("/api/review").then((r) => r.json()),
    fetch("/api/user").then((r) => (r.ok ? r.json() : [])).catch(() => []),
    fetch("/api/presets").then((r) => (r.ok ? r.json() : [])).catch(() => []).then((p) => { state.presets = p; }),
  ]);
  state.catalog = [...user, ...cells, ...cands];
  state.review = review;
  state.catalog.forEach((c) => state.byId.set(c.id, c));
  LIVE.forEach((c) => state.byId.set(c.id, c));
  const fams = [...new Set(cands.map((c) => c.family))];
  fams.forEach((f) => $("rFamily").append(el("option", { value: f, textContent: f })));

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem("motifloom.project")); } catch { /* start fresh */ }
  project = saved?.layers?.every((l) => review[baseId(l.id)]?.status === "approved") && LAYOUTS[saved.layout] ? saved : defaultProject();
  realRugSize();
  ensureSets();
  await Promise.all(project.layers.map((l) => loadMotif(l.id)));

  document.querySelectorAll(".tab").forEach((t) => { t.onclick = () => (t.dataset.view === "lab" ? openLab() : setView(t.dataset.view)); });
  segmented("kindFilter", "kind", (k) => { state.filter.kind = k; renderLibrary(); $("library").scrollTop = 0; });
  try { state.viewer = createViewer($("gl")); } catch (e) { console.error(e); }
  bake.worker = new Worker("./material-worker.js", { type: "module" });
  if (!state.viewer) $("viewMode").querySelectorAll("[data-mode=lit],[data-mode='3d']").forEach((b) => { b.disabled = true; b.title = "WebGL is not available in this browser"; });
  segmented("viewMode", "mode", (m) => setMode(m));
  segmented("previewRepeat", "r", (r) => { state.repeat = +r; paintView(); });
  segmented("shape3d", "shape", (s) => setShape(s));
  segmented("backdrop", "bg", (b) => { state.viewer.view.backdrop = b; paintView(); });
  segmented("threads3d", "t", (t) => { project.threads3d = t === "3d"; persist(); paintView(); });
  $("search").oninput = (e) => { state.filter.q = e.target.value; renderLibrary(); };
  $("seams").onchange = (e) => { state.showSeams = e.target.checked; paintView(); };
  $("undo").onclick = undo;
  $("redo").onclick = redo;
  wireMenus();
  decorate();
  wireTheme();
  wireWelcome();
  wireCommands();
  wirePanelTabs();
  wireMake();
  wireTips();
  wireSectionFolds();
  secTip("secColour", "The Ground, then Ink, Fill A and Fill B for each colour set. Click a swatch to change it, pick a palette, or Generate one from colour theory.");
  secTip("secLayers", "Layers stack from the bottom up. Click one to edit it; drag on the view to move it. Pick a pattern in the Library to replace the selected layer.");
  $("exportOpen").onclick = () => $("exportDialog").showModal();
  $("exportClose").onclick = () => $("exportDialog").close();
  $("exportDialog").onclick = (e) => { if (e.target === $("exportDialog")) $("exportDialog").close(); };
  for (const b of $("mapsList").querySelectorAll("button")) b.onclick = () => { $("mapsMenu").open = false; setMode(b.dataset.mode); };
  $("randomize").onclick = randomize;
  wireKeep();
  wireStyles();
  $("export").onclick = exportSet;
  const sizeHint = () => {
    const A = +$("shape").value, w = +$("size").value, h = w / A;
    $("sizeHint").textContent = A === 1 ? `Output ${w} × ${w} px.`
      : `Output ${w} × ${h} px: the tile repeated ${A} times along the strip.` + (h < 512 ? " Low detail at this height; pick a larger size." : "");
    if (A === 1 && w > 4096) $("sizeHint").textContent = "8192 is for strips only.";
  };
  $("shape").onchange = $("size").onchange = () => { sizeHint(); markPresets(); };
  wireIconSize();
  sizeHint();
  $("name").onchange = (e) => mutate(() => { project.name = e.target.value.trim() || "tile"; });
  $("engine").onchange = (e) => mutate(() => { project.normalFormat = e.target.value; });
  $("harmony").onclick = () => { const pal = theoryPalette({ scheme: $("scheme").value }); mutate(() => { project.palette = pal; }, true); };
  $("shuffle").onclick = () => mutate(() => {
    state.paletteName = null;
    const p = project.palette, a = [p[2], p[3], p[0], p[1]];
    project.palette = withExtras(Math.random() < 0.5 ? a : [p[1], p[0], p[3], p[2]]);
  }, true);
  $("paletteImage").onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => { state.paletteName = "From your image"; mutate(() => { project.palette = withExtras(extractPalette(img)); }, true); URL.revokeObjectURL(img.src); };
    img.src = URL.createObjectURL(f);
    e.target.value = "";
  };
  wirePop();
  wireShowroom(showroomHooks());
  $("toShowroom").onclick = () => { setView("showroom"); addToShowroom(); };
  $("carpetOpen").onclick = openCarpets;
  $("inspTabs").querySelectorAll("button").forEach((b) => { b.onclick = () => setInspTab(b.dataset.insp); });
  $("addRing").onclick = async () => {
    const id = RUG_BANDS[project.layers.filter((l) => l.role === "ring").length % RUG_BANDS.length];
    await loadMotif(id);
    mutate(() => addRugRing(id, DEFAULTS.band), true);
  };
  $("addLayer").onclick = async () => {
    const stamp = approved().find((c) => c.kind === "stamp");
    if (!stamp) return;
    await loadMotif(stamp.id);
    const L = LAYOUTS[project.layout];
    mutate(() => {
      project.layers.push({ id: stamp.id, ...DEFAULTS.stamp, x: (L.pos[0] + 0.5) % 1, y: (L.pos[1] + 0.5) % 1, scale: L.scale * 0.45 });
      state.activeLayer = project.layers.length - 1;
    }, true);
  };
  ["rStatus", "rKind", "rFamily", "rSensitive"].forEach((id) => { $(id).onchange = () => { state.rPage = 0; renderReview(); }; });
  $("rPrev").onclick = () => { state.rPage--; renderReview(); $("review").scrollTop = 0; };
  $("rNext").onclick = () => { state.rPage++; renderReview(); $("review").scrollTop = 0; };
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.target.matches?.("input[type=text],input[type=search],input:not([type]),textarea")) {
      const k = e.key.toLowerCase();
      if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redo(); return; }
      if (k === "z") { e.preventDefault(); undo(); return; }
    }
    if ($("review").hidden || e.target.matches("input,select")) return;
    const card = document.querySelector(".rcard:hover");
    if (!card) return;
    if (e.key === "a") setStatus(card.dataset.id, "approved");
    if (e.key === "r") setStatus(card.dataset.id, "rejected");
  });
  new ResizeObserver(() => { if (state.tile && !$("studio").hidden) paintView(); }).observe($("canvasWrap"));
  wireDrag();
  wireKeys();
  wireLabKeys();
  wireImport();
  wireBrush();
  try { state.sheet = JSON.parse(localStorage.getItem("motifloom.sheet")) || []; } catch { state.sheet = []; }
  $("batchBox").ontoggle = () => { if ($("batchBox").open) renderBatch(); };
  $("sheetBox").ontoggle = () => { if ($("sheetBox").open) renderSheet(); };
  renderPanels();
  updatePending();
  schedule();
  window.motifLoom = { project: () => project, state, renderTile, seamReport, setLayout, randomize, loadMotif, schedule, renderPanels,
    setProject: (p) => { project = p; }, setMode, bake, runBake, exportSet, presetMaterial, draw, setView, showroom: showroomState };
}

function undo() {
  const prev = state.history.pop();
  if (!prev) return;
  (state.future ||= []).push(JSON.stringify(project));
  restore(prev);
}

function redo() {
  const next = state.future?.pop();
  if (!next) return;
  state.history.push(JSON.stringify(project));
  restore(next);
}

function restore(json) {
  project = JSON.parse(json);
  state.activeLayer = Math.min(state.activeLayer, project.layers.length - 1);
  Promise.all(project.layers.map((l) => loadMotif(l.id))).then(() => { renderPanels(); schedule(); persist(); });
}

boot().catch((e) => {
  document.body.prepend(el("p", { textContent: "Motif Loom could not start: " + e.message + ". Launch it with serve.py." }));
});
