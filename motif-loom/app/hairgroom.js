// Hair Groom: comb, part, cut and shape human hair on the 3D model, zone by zone, as in XGen or
// Ornatrix, with the hairs drawn as real strands from the same engine Painter bakes with.
// Opened from the Motif Loom Hair panel in Painter (Groom… beside a zone): it reads the model,
// the painted zones and their settings from exports/_painter_hair/<model>/, and saves each zone's
// groom there (groom/<zone>.bin, see hair_groom_data.js); Send to Painter bakes it onto the layer.
// The brushes change a map over the layout, on top of the anatomy (hair_anatomy.js), so what is
// not brushed keeps growing the way that part of the body grows.

import { surfaceGrid, PRESETS, ZONES, distOnSkin } from "./hair.js";
import { fieldFor, faceFrame, EDGE, noise3 } from "./hair_anatomy.js";
import { emptyGroom, readGroom, writeGroom, applyGroom, cellAt, PLANES, guideFrame, guidePull, guidedPoints } from "./hair_groom_data.js";
import { clamp01, hexRGB, hash2 as hash } from "./util.js";

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const DIR = q.get("d") || "";
const BASE = `/exports/_painter_hair/${encodeURIComponent(DIR)}/`;
const G = 1024;                        // the grid over the layout: the groom's cells, and the brushes' (as the baker's)
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const status = (t) => { $("status").textContent = t; };

let session, mesh, grid, cellMM, unitMM, mid, face;
const zones = new Map();               // id -> zone (weights, points, field, groom, strands)
let current = null;

// ---------------------------------------------------------------- loading
async function load() {
  if (!DIR) { $("msg").textContent = "Open this from the Motif Loom Hair panel in Painter (Groom… beside a zone)."; return; }
  session = await (await fetch(BASE + "groom/session.json", { cache: "no-store" })).json();
  $("sub").textContent = `${session.project || DIR} · ${session.textureSet || ""}`;
  unitMM = session.unitMM;
  const text = await (await fetch(BASE + "mesh.obj", { cache: "no-store" })).text();
  mesh = parseOBJ(text, session.textureSet || "");
  if (!unitMM) unitMM = session.heightCM > 0 ? (session.heightCM * 10) / mesh.height : mesh.height < 5 ? 1000 : mesh.height < 400 ? 10 : 1;
  mid = session.mid ?? mesh.midX;
  $("msg").textContent = "Laying the model out…";
  await new Promise((r) => setTimeout(r, 10));
  grid = surfaceGrid(mesh, G);
  cellMM = new Float32Array(G * G);
  for (let c = 0; c < G * G; c++) {
    if (!grid.has[c]) continue;
    const o = c * 3, Tu = grid.Tu, Tv = grid.Tv;
    const cx = Tu[o + 1] * Tv[o + 2] - Tu[o + 2] * Tv[o + 1], cy = Tu[o + 2] * Tv[o] - Tu[o] * Tv[o + 2], cz = Tu[o] * Tv[o + 1] - Tu[o + 1] * Tv[o];
    cellMM[c] = (Math.sqrt(Math.hypot(cx, cy, cz)) / G) * unitMM;
  }
  // the zones: their painted weights on the grid, and their grooms
  for (const z of session.zones) {
    const W = await maskOf(BASE + z.mask);
    const pts = [];
    for (let c = 0; c < G * G; c++) if (grid.has[c] && W[c] > 0.2) pts.push({ c, w: W[c], p: [grid.pos[c * 3], grid.pos[c * 3 + 1], grid.pos[c * 3 + 2]], n: [grid.nrm[c * 3], grid.nrm[c * 3 + 1], grid.nrm[c * 3 + 2]] });
    let g = null;
    try { const r = await fetch(BASE + `groom/${z.id}.bin`, { cache: "no-store" }); if (r.ok) g = readGroom(await r.arrayBuffer()); } catch {}
    if (!g || g.R !== G) g = emptyGroom(G);
    const kind = (ZONES.find((k) => k.id === z.id) || {}).flow || "limbs";
    const set = PRESETS[z.id] || {}, S = { ...(set[z.preset] || Object.values(set)[0] || {}), ...(session.colour ? { colour: session.colour } : {}), ...(z.settings || {}) };
    let guides = [];
    try { const r = await fetch(BASE + `groom/${z.id}.guides.json`, { cache: "no-store" }); if (r.ok) guides = (await r.json()).guides || []; } catch {}
    zones.set(z.id, { ...z, kind, S, W, pts, groom: g, guides, frames: guides.map(guideFrame), cells: null, field: null, strands: null, dirty: true });
    const o = document.createElement("option");
    o.value = z.id; o.textContent = z.label || z.id;
    $("zone").appendChild(o);
  }
  const P = (id) => (zones.get(id) || {}).pts || [];
  face = faceFrame(P("beard"), P("moustache"), mid);
  setupGL();
  current = zones.has(q.get("zone")) ? q.get("zone") : session.zones[0]?.id;
  $("zone").value = current;
  selectZone(current);
  frameZone();
  $("msg").textContent = "";
  status("Brush on the model. Send to Painter bakes the groom onto the hair layer.");
  window.hairGroom = { zones, grid, cam, pick, dab, eye, redraw, get current() { return current; } };   // for the console
}

function parseOBJ(text, only) {
  const V = [], T = [], faces = [];
  let mtl = "", lo = Infinity, hi = -Infinity, xl = Infinity, xh = -Infinity;
  for (const line of text.split("\n")) {
    const p = line.trim().split(/\s+/);
    if (p[0] === "v") { const v = [+p[1], +p[2], +p[3]]; V.push(v); lo = Math.min(lo, v[1]); hi = Math.max(hi, v[1]); xl = Math.min(xl, v[0]); xh = Math.max(xh, v[0]); }
    else if (p[0] === "vt") T.push([+p[1], +p[2]]);
    else if (p[0] === "usemtl") mtl = p.slice(1).join(" ");
    else if (p[0] === "f" && (!only || mtl === only)) {
      const c = p.slice(1).map((s) => s.split("/")).map((a) => [+a[0] > 0 ? +a[0] - 1 : V.length + +a[0], a[1] ? (+a[1] > 0 ? +a[1] - 1 : T.length + +a[1]) : -1]);
      for (let k = 1; k + 1 < c.length; k++) if (c[0][1] >= 0 && c[k][1] >= 0 && c[k + 1][1] >= 0) faces.push([c[0], c[k], c[k + 1]]);
    }
  }
  const weld = new Map(), wid = V.map((p) => { const k = p.map((x) => x.toFixed(4)).join(","); if (!weld.has(k)) weld.set(k, weld.size); return weld.get(k); });
  const acc = new Float64Array(weld.size * 3);
  for (const f of faces) {
    const [a, b, c] = f.map((x) => V[x[0]]);
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const x of f) for (let k = 0; k < 3; k++) acc[wid[x[0]] * 3 + k] += n[k];
  }
  const nrm = (w) => { const v = [acc[w * 3], acc[w * 3 + 1], acc[w * 3 + 2]], l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const tris = faces.map((f) => f.map(([v, t]) => ({ p: V[v], n: nrm(wid[v]), u: T[t][0], v: T[t][1] })));
  return { tris, height: hi - lo, midX: (xl + xh) / 2 };
}

async function maskOf(url) {
  const W = new Float32Array(G * G);
  try {
    const img = await createImageBitmap(await (await fetch(url, { cache: "no-store" })).blob());
    const cv = new OffscreenCanvas(G, G), cx = cv.getContext("2d");
    cx.imageSmoothingQuality = "high";
    cx.drawImage(img, 0, 0, G, G);
    const d = cx.getImageData(0, 0, G, G).data;
    for (let i = 0; i < G * G; i++) W[i] = d[i * 4] / 255;
  } catch (e) { console.warn("mask", url, e); }
  return W;
}

// ---------------------------------------------------------------- a zone's hair
// Per cell: the anatomy (worked out once), the zone's edge, and the roots.
function prepare(z) {
  if (z.cells) return;
  const S = z.S, groomK = clamp01(S.groom ?? 0), E = EDGE[z.kind] || EDGE.limbs;
  z.field = fieldFor(z.kind, z.pts, S, { mid, face, unitMM });
  const inside = new Uint8Array(G * G);
  for (const q of z.pts) inside[q.c] = 1;
  const dIn = distOnSkin(grid, G, cellMM, (c) => !inside[c]);
  const feather = lerp(E.feather, 0.4, groomK), pk = unitMM / E.patch, ek = unitMM / (E.feather * 0.6 + 0.5), patchy = clamp01(S.patchy ?? 0);
  const cells = [];
  for (let c = 0; c < G * G; c++) {
    if (grid.has[c] !== 1 || !(z.W[c] > 0.01)) continue;
    const p = [grid.pos[c * 3], grid.pos[c * 3 + 1], grid.pos[c * 3 + 2]], n = [grid.nrm[c * 3], grid.nrm[c * 3 + 1], grid.nrm[c * 3 + 2]];
    const f = z.field(p, n);
    let w = z.W[c];
    if (feather > 0.45) w *= sstep(0, 1, dIn[c] / feather + (noise3(p[0] * ek, p[1] * ek, p[2] * ek, 5) - 0.5) * 0.9 * (1 - groomK));
    if (patchy > 0) w *= lerp(1, sstep(0.28, 0.62, noise3(p[0] * pk, p[1] * pk, p[2] * pk, 7)), patchy * (f.patch ?? 0.7));
    cells.push({ c, p, n, f, w, k: cellAt(z.groom, ((c % G) + 0.5) / G, 1 - (Math.floor(c / G) + 0.5) / G) });
  }
  z.cells = cells;
}

// The hairs as 3D curves: { counts, pts (x,y,z per point), col (r,g,b per curve), width (per curve) }.
// frac: the share of the hairs drawn; segs: points per hair.
function grow(z, frac, segs) {
  prepare(z);
  const S = z.S, g = z.groom, groomK = clamp01(S.groom ?? 0);
  const base = hexRGB(S.colour, "#2a1f17"), grey = [0.72, 0.71, 0.69], white = [0.93, 0.92, 0.9];
  const pts = [], counts = [], col = [], width = [];
  let id = 0;
  for (const cl of z.cells) {
    const f = applyGroom(g, cl.k, cl.f, cl.n);
    const expect = (S.density / 100) * cellMM[cl.c] ** 2 * cl.w * f.dens * frac;
    let m = Math.floor(expect); if (hash(cl.c, 991) < expect - m) m++;
    if (!m) continue;
    const o = cl.c * 3, Tu = [grid.Tu[o], grid.Tu[o + 1], grid.Tu[o + 2]], Tv = [grid.Tv[o], grid.Tv[o + 1], grid.Tv[o + 2]], n = cl.n;
    for (let h = 0; h < m; h++) {
      const hid = cl.c * 16 + h, r = (k) => hash(hid, k);
      id++;
      // the root, somewhere in the cell
      const du = (r(1) - 0.5) / G, dv = (r(2) - 0.5) / G;
      const root = [cl.p[0] + Tu[0] * du - Tv[0] * dv, cl.p[1] + Tu[1] * du - Tv[1] * dv, cl.p[2] + Tu[2] * du - Tv[2] * dv];
      const Lmm = Math.max(0.05, S.length * f.len * (1 + S.lengthVar * (1 - 0.75 * groomK) * (r(3) * 2 - 1)));
      const L = Lmm / unitMM;
      const lift = clamp01((S.lift * f.lift + f.liftAdd) * (0.7 + 0.6 * r(5)));
      const curl = clamp01(S.curl + f.curlAdd), curlA = (curl * (0.5 + r(7)) * S.curlSize * 0.3) / unitMM, curlP = r(8) * 6.283, curlF = 1 / Math.max(0.3, S.curlSize * (0.7 + 0.6 * r(9)));
      // the way it grows, turned by Direction and its own stray
      const turn = ((S.angle || 0) * Math.PI) / 180 + (r(6) * 2 - 1) * S.spread * (1 - 0.6 * groomK) * 1.2;
      const b0 = [n[1] * f.d[2] - n[2] * f.d[1], n[2] * f.d[0] - n[0] * f.d[2], n[0] * f.d[1] - n[1] * f.d[0]];
      const ct = Math.cos(turn), st = Math.sin(turn);
      const d = [f.d[0] * ct + b0[0] * st, f.d[1] * ct + b0[1] * st, f.d[2] * ct + b0[2] * st];
      const b = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]];
      const A = 0.07 + lift * 1.2, ca = Math.cos(A), sa = Math.sin(A);
      // guides near the root: the hair takes their shape (in 3D), blended with its own by their pull
      const pull = z.guides.length ? guidePull(z.frames, z.guides, root, unitMM) : null, ga = pull ? Math.min(1, pull.total) : 0;
      const gLenMM = ga ? pull.list.reduce((a, q) => a + q.f.len * q.w, 0) / pull.total * unitMM : 0;
      const effMM = ga ? gLenMM * ga + Lmm * (1 - ga) : Lmm;
      // enough points to draw its curls (about six per wave), and to follow a guide's bends
      const np = Math.min(32, Math.max(ga ? Math.max(segs, 10) : segs, curl > 0.03 ? Math.ceil(effMM * curlF * 6) + 2 : 0));
      const gp = ga ? guidedPoints(pull, root, n, np, 1 + S.lengthVar * (1 - 0.75 * groomK) * (r(3) * 2 - 1) * 0.5) : null;
      const tw = turn * 0.5, cw = Math.cos(tw), sw = Math.sin(tw);
      for (let s = 0; s < np; s++) {
        const t = s / (np - 1), along = L * t;
        // rises at its lift, bending back down toward the skin along its length
        const up = along * sa * (1 - 0.45 * t) + 0.15 / unitMM;
        // the curl fades in along the hair: straight at the root, curling as it grows (as the bake)
        const ramp = curlA * sstep(0, 1.5 / curlF, effMM * t), ph = curlP + 6.283 * curlF * effMM * t;
        const side = ramp * Math.sin(ph);                       // a corkscrew: side to side and off the skin
        const lift2 = ramp * 0.6 * (1 - Math.cos(ph));
        let P = [root[0] + d[0] * along * ca + n[0] * up, root[1] + d[1] * along * ca + n[1] * up, root[2] + d[2] * along * ca + n[2] * up];
        if (gp) {
          // the guided shape, turned a little about the skin's normal by this hair's own stray
          const v = [gp[s][0] - root[0], gp[s][1] - root[1], gp[s][2] - root[2]], vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
          const x = [n[1] * v[2] - n[2] * v[1], n[2] * v[0] - n[0] * v[2], n[0] * v[1] - n[1] * v[0]];
          const q = [v[0] * cw + x[0] * sw + n[0] * vn * (1 - cw), v[1] * cw + x[1] * sw + n[1] * vn * (1 - cw), v[2] * cw + x[2] * sw + n[2] * vn * (1 - cw)];
          const gq = [root[0] + q[0] + n[0] * 0.15 / unitMM, root[1] + q[1] + n[1] * 0.15 / unitMM, root[2] + q[2] + n[2] * 0.15 / unitMM];
          P = [gq[0] * ga + P[0] * (1 - ga), gq[1] * ga + P[1] * (1 - ga), gq[2] * ga + P[2] * (1 - ga)];
        }
        pts.push(P[0] + n[0] * lift2 + b[0] * side, P[1] + n[1] * lift2 + b[1] * side, P[2] + n[2] * lift2 + b[2] * side);
      }
      counts.push(np);
      let hc = base;
      if (r(10) < S.greys) hc = r(11) < 0.5 ? grey : white;
      const v = 1 + S.colourVar * (r(12) * 2 - 1) * 0.6;
      col.push(hc[0] * v, hc[1] * v, hc[2] * v);
      width.push((S.thick * (0.8 + 0.4 * r(4))) / unitMM);
    }
  }
  return { counts, pts, col, width, n: id };
}

// ---------------------------------------------------------------- drawing
let gl, cv, meshProg, lineProg, idProg, meshBuf, meshCount, idFbo, idTex, idDepth, zoneTex;
const cam = { target: [0, 0, 0], dist: 10, yaw: 0, pitch: 0.1, fov: 0.6 };
function setupGL() {
  cv = $("c");
  gl = cv.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true });   // kept, so the view can be captured
  if (!gl) { $("msg").textContent = "This browser has no WebGL2."; return; }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  meshProg = prog(`#version 300 es
    in vec3 aP; in vec3 aN; in vec2 aU; uniform mat4 uMVP; out vec3 vN; out vec2 vU; out vec3 vP;
    void main() { vN = aN; vU = aU; vP = aP; gl_Position = uMVP * vec4(aP, 1.0); }`, `#version 300 es
    precision highp float; in vec3 vN; in vec2 vU; in vec3 vP; uniform vec3 uEye; uniform sampler2D uZone; uniform float uTint; out vec4 o;
    void main() {
      vec3 n = normalize(vN), v = normalize(uEye - vP), l = normalize(v + vec3(0.3, 0.6, 0.2));
      float d = max(dot(n, l), 0.0), rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
      vec3 skin = vec3(0.80, 0.63, 0.53);
      float z = texture(uZone, vec2(vU.x, 1.0 - vU.y)).r * uTint;
      skin = mix(skin, vec3(0.95, 0.55, 0.25), z * 0.45);
      o = vec4(skin * (0.28 + 0.8 * d) + rim * 0.08, 1.0);
    }`);
  lineProg = prog(`#version 300 es
    in vec3 aP; in vec3 aC; uniform mat4 uMVP; uniform float uPS; out vec3 vC;
    void main() { vC = aC; gl_Position = uMVP * vec4(aP, 1.0); gl_Position.z -= 0.00002 * gl_Position.w; gl_PointSize = uPS; }`, `#version 300 es
    precision highp float; in vec3 vC; uniform float uA; out vec4 o; void main() { o = vec4(vC, uA); }`);
  idProg = prog(`#version 300 es
    in vec3 aP; in vec2 aU; uniform mat4 uMVP; out vec2 vU; void main() { vU = aU; gl_Position = uMVP * vec4(aP, 1.0); }`, `#version 300 es
    precision highp float; precision highp int; in vec2 vU; uniform int uG; out vec4 o;
    void main() {
      int x = clamp(int(floor(vU.x * float(uG))), 0, uG - 1), y = clamp(int(floor((1.0 - vU.y) * float(uG))), 0, uG - 1);
      int id = y * uG + x + 1;
      o = vec4(float(id & 255), float((id >> 8) & 255), float((id >> 16) & 255), 255.0) / 255.0;
    }`);
  // the model, unindexed: position, normal, uv
  const T = mesh.tris, data = new Float32Array(T.length * 3 * 8);
  let k = 0;
  for (const t of T) for (const v of t) { data.set([v.p[0], v.p[1], v.p[2], v.n[0], v.n[1], v.n[2], v.u, v.v], k); k += 8; }
  meshBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  meshCount = T.length * 3;
  zoneTex = gl.createTexture();
  idTex = gl.createTexture(); idDepth = gl.createRenderbuffer(); idFbo = gl.createFramebuffer();
  window.addEventListener("resize", resize);
  resize();
}
function resize() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
  gl.bindTexture(gl.TEXTURE_2D, idTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.bindRenderbuffer(gl.RENDERBUFFER, idDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, cv.width, cv.height);
  gl.bindFramebuffer(gl.FRAMEBUFFER, idFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, idTex, 0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, idDepth);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  idStale = true; redraw();
}

// matrices (column-major)
function persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]; }
function lookAt(e, c, u) {
  let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]], l = Math.hypot(...z); z = z.map((x) => x / l);
  let x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]]; l = Math.hypot(...x); x = x.map((v) => v / l);
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1];
}
function mul(a, b) { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }
const eye = () => [cam.target[0] + cam.dist * Math.cos(cam.pitch) * Math.sin(cam.yaw), cam.target[1] + cam.dist * Math.sin(cam.pitch), cam.target[2] + cam.dist * Math.cos(cam.pitch) * Math.cos(cam.yaw)];
function mvp() { return mul(persp(cam.fov, cv.width / cv.height, cam.dist * 0.01, cam.dist * 20), lookAt(eye(), cam.target, [0, 1, 0])); }

// the hair's line buffers per zone
function strandBuffer(z, frac) {
  const s = grow(z, frac, 6);
  const nseg = s.counts.reduce((a, c) => a + c - 1, 0), data = new Float32Array(nseg * 2 * 6);
  let p = 0, k = 0, ci = 0;
  for (const cnt of s.counts) {
    const r = s.col[ci * 3], g = s.col[ci * 3 + 1], b = s.col[ci * 3 + 2];
    for (let i = 0; i + 1 < cnt; i++) {
      for (const j of [i, i + 1]) {
        const t = j / (cnt - 1), sh = 0.55 + 0.45 * t;
        data.set([s.pts[(p + j) * 3], s.pts[(p + j) * 3 + 1], s.pts[(p + j) * 3 + 2], r * sh, g * sh, b * sh], k); k += 6;
      }
    }
    p += cnt; ci++;
  }
  if (!z.buf) z.buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, z.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  z.verts = nseg * 2; z.hairs = s.n; z.dirty = false;
}

let raf = 0, idStale = true, light = false;
function redraw() { if (!raf) raf = requestAnimationFrame(draw); }
function draw() {
  raf = 0;
  if (!gl) return;
  const M = mvp(), frac = (+$("shown").value / 100) * (light ? 0.35 : 1);
  for (const z of zones.values()) {
    const show = z.id === current || $("others").checked;
    if (show && (z.dirty || z.frac !== frac)) { strandBuffer(z, frac); z.frac = frac; }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.clearColor(0.08, 0.085, 0.1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  // the model
  gl.useProgram(meshProg);
  gl.uniformMatrix4fv(gl.getUniformLocation(meshProg, "uMVP"), false, M);
  gl.uniform3fv(gl.getUniformLocation(meshProg, "uEye"), eye());
  gl.uniform1f(gl.getUniformLocation(meshProg, "uTint"), $("showZone").checked ? 1 : 0);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, zoneTex); gl.uniform1i(gl.getUniformLocation(meshProg, "uZone"), 0);
  bindMesh(meshProg, true);
  gl.drawArrays(gl.TRIANGLES, 0, meshCount);
  // the hair
  gl.useProgram(lineProg);
  gl.uniformMatrix4fv(gl.getUniformLocation(lineProg, "uMVP"), false, M);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  for (const z of zones.values()) {
    if (!(z.id === current || $("others").checked) || !z.verts) continue;
    gl.uniform1f(gl.getUniformLocation(lineProg, "uA"), z.id === current ? 0.9 : 0.55);
    gl.bindBuffer(gl.ARRAY_BUFFER, z.buf);
    const aP = gl.getAttribLocation(lineProg, "aP"), aC = gl.getAttribLocation(lineProg, "aC");
    gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC, 3, gl.FLOAT, false, 24, 12);
    gl.drawArrays(gl.LINES, 0, z.verts);
  }
  gl.disable(gl.BLEND);
  drawGuides(M);
  idStale = true;
  const z = zones.get(current);
  if (z) $("sub").textContent = `${session.project || DIR} · ${z.label || z.id}: ${z.hairs?.toLocaleString() ?? 0} hairs shown`;
}
function bindMesh(p, withNormals) {
  gl.bindBuffer(gl.ARRAY_BUFFER, meshBuf);
  const aP = gl.getAttribLocation(p, "aP"), aN = gl.getAttribLocation(p, "aN"), aU = gl.getAttribLocation(p, "aU");
  gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 32, 0);
  if (withNormals && aN >= 0) { gl.enableVertexAttribArray(aN); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 32, 12); }
  if (aU >= 0) { gl.enableVertexAttribArray(aU); gl.vertexAttribPointer(aU, 2, gl.FLOAT, false, 32, 24); }
}
// The grid cell under a point on the screen (0: none).
function pick(x, y) {
  if (idStale) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, idFbo);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(idProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(idProg, "uMVP"), false, mvp());
    gl.uniform1i(gl.getUniformLocation(idProg, "uG"), G);
    for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i);
    bindMesh(idProg, false);
    gl.drawArrays(gl.TRIANGLES, 0, meshCount);
    idStale = false;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, idFbo);
  const px = new Uint8Array(4), dpr = cv.width / cv.getBoundingClientRect().width;
  gl.readPixels(Math.round(x * dpr), Math.round(cv.height - y * dpr), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const id = px[0] | (px[1] << 8) | (px[2] << 16);
  return id > 0 && grid.has[id - 1] ? id - 1 : -1;
}

function selectZone(id) {
  current = id;
  const z = zones.get(id);
  if (!z) return;
  prepare(z);
  // the zone, as a texture for the tint
  const t = new Uint8Array(G * G);
  for (let i = 0; i < G * G; i++) t[i] = Math.round(clamp01(z.W[i]) * 255);
  gl.bindTexture(gl.TEXTURE_2D, zoneTex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, G, G, 0, gl.RED, gl.UNSIGNED_BYTE, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  z.dirty = true; undo.length = 0; redo.length = 0;
  redraw();
}
function frameZone() {
  const z = zones.get(current);
  if (!z || !z.pts.length) return;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let nz = 0, nx = 0;
  for (const q of z.pts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q.p[k]); hi[k] = Math.max(hi[k], q.p[k]); }
  for (const q of z.pts) { nz += q.n[2]; nx += q.n[0]; }
  cam.target = lo.map((v, k) => (v + hi[k]) / 2);
  cam.dist = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1.6 + 1e-3;
  cam.yaw = Math.atan2(nx, nz); cam.pitch = 0.1;
  redraw();
}

// ---------------------------------------------------------------- brushes
const TOOLS = [
  ["guide", "Guide", "Drag along the skin to lay down a guide curve: the hair around it takes its shape. Shape pulls it off the skin."],
  ["shape", "Shape", "Drag a guide's points (orbit to pull them toward or away from you, in depth). Click a guide to select it."],
  ["comb", "Comb", "Drag the way the hair should lie."],
  ["part", "Part", "Drag along a parting: the hair either side lies away from it."],
  ["smooth", "Smooth", "Evens out the way the hair lies under the brush."],
  ["length", "Length", "Longer; Shift: shorter (a trim)."],
  ["density", "Density", "More hair; Shift: thinner, down to none."],
  ["lift", "Lift", "Stands the hair up; Shift: flatter."],
  ["clump", "Clump", "Gathers the hair into locks; Shift: looser."],
  ["curl", "Curl", "Curlier; Shift: straighter."],
  ["freeze", "Freeze", "Protects the hair from the other brushes; Shift: thaws."],
  ["erase", "Erase", "Back to as it grows (the anatomy alone)."],
];
let tool = "comb";
for (const [k, label, hint] of TOOLS) {
  const b = document.createElement("button");
  b.textContent = label; b.title = hint; b.dataset.k = k;
  b.onclick = () => { tool = k; for (const e of $("tools").children) e.classList.toggle("on", e.dataset.k === k); $("toolHint").textContent = hint; };
  $("tools").appendChild(b);
}
$("tools").firstChild.click();

const undo = [], redo = [];
const snap = (g) => Object.fromEntries(PLANES.map((k) => [k, g[k].slice()]));
const restore = (g, s) => { for (const k of PLANES) g[k].set(s[k]); };

function dab(z, hitC, delta, shift) {
  const g = z.groom, hp = [grid.pos[hitC * 3], grid.pos[hitC * 3 + 1], grid.pos[hitC * 3 + 2]];
  const e = eye(), dist = Math.hypot(e[0] - hp[0], e[1] - hp[1], e[2] - hp[2]);
  const R = (+$("size").value * (2 * dist * Math.tan(cam.fov / 2))) / cv.getBoundingClientRect().height;
  const k0 = +$("strength").value / 100;
  const centres = [{ c: hp, d: delta, sx: 1 }];
  if ($("mirror").checked) centres.push({ c: [2 * mid - hp[0], hp[1], hp[2]], d: delta && [-delta[0], delta[1], delta[2]], sx: -1 });
  // smooth: the average way under the brush, first
  let avg = null;
  if (tool === "smooth") {
    avg = [0, 0, 0];
    for (const cl of z.cells) {
      const dd = Math.hypot(cl.p[0] - hp[0], cl.p[1] - hp[1], cl.p[2] - hp[2]);
      if (dd > R) continue;
      const f = applyGroom(g, cl.k, cl.f, cl.n);
      avg[0] += f.d[0]; avg[1] += f.d[1]; avg[2] += f.d[2];
    }
  }
  const touched = new Set();
  for (const ctr of centres) {
    for (const cl of z.cells) {
      const dd = Math.hypot(cl.p[0] - ctr.c[0], cl.p[1] - ctr.c[1], cl.p[2] - ctr.c[2]);
      if (dd > R) continue;
      const k = cl.k;
      if (touched.has(k + ":" + ctr.sx)) continue;
      touched.add(k + ":" + ctr.sx);
      const fall = (1 - (dd / R) ** 2) ** 2, frz = tool === "freeze" ? 0 : g.frz[k] / 255;
      const f = k0 * fall * (1 - frz);
      if (f <= 0.001) continue;
      const n = cl.n;
      const flat = (v) => { const t = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; const u = [v[0] - t * n[0], v[1] - t * n[1], v[2] - t * n[2]], l = Math.hypot(...u); return l > 1e-9 ? u.map((x) => x / l) : null; };
      const combTo = (t, amt) => {
        if (!t) return;
        const w = g.w[k] / 255, old = [(g.dx[k] - 128) / 127, (g.dy[k] - 128) / 127, (g.dz[k] - 128) / 127];
        const m = [old[0] * w * (1 - amt) + t[0] * amt, old[1] * w * (1 - amt) + t[1] * amt, old[2] * w * (1 - amt) + t[2] * amt], l = Math.hypot(...m) || 1;
        g.dx[k] = 128 + Math.round((127 * m[0]) / l); g.dy[k] = 128 + Math.round((127 * m[1]) / l); g.dz[k] = 128 + Math.round((127 * m[2]) / l);
        g.w[k] = Math.round(255 * (w + (1 - w) * amt));
      };
      const add = (plane, amount, lo = 0) => { g[plane][k] = Math.max(lo, Math.min(255, Math.round(g[plane][k] + amount))); };
      switch (tool) {
        case "comb": if (ctr.d) combTo(flat(ctr.d), Math.min(1, f * 0.55)); break;
        case "part": {
          if (!ctr.d) break;
          const sd = flat(ctr.d);
          if (!sd) break;
          let perp = [n[1] * sd[2] - n[2] * sd[1], n[2] * sd[0] - n[0] * sd[2], n[0] * sd[1] - n[1] * sd[0]];
          const rel = [cl.p[0] - ctr.c[0], cl.p[1] - ctr.c[1], cl.p[2] - ctr.c[2]];
          if (perp[0] * rel[0] + perp[1] * rel[1] + perp[2] * rel[2] < 0) perp = perp.map((x) => -x);
          combTo(perp, Math.min(1, f * 0.7));
          break;
        }
        case "smooth": if (avg) combTo(flat(ctr.sx < 0 ? [-avg[0], avg[1], avg[2]] : avg), f * 0.6); break;
        case "length": add("len", (shift ? -1 : 1) * f * 14, 1); break;
        case "density": add("dens", (shift ? -1 : 1) * f * 16, 0); break;
        case "lift": add("lift", (shift ? -1 : 1) * f * 14); break;
        case "clump": add("clump", (shift ? -1 : 1) * f * 14); break;
        case "curl": add("curl", (shift ? -1 : 1) * f * 14); break;
        case "freeze": g.frz[k] = shift ? Math.max(0, g.frz[k] - Math.round(f * 255)) : Math.min(255, g.frz[k] + Math.round(f * 255)); break;
        case "erase":
          for (const [pl, v] of [["w", 0], ["len", 128], ["dens", 128], ["lift", 128], ["clump", 128], ["curl", 128]]) g[pl][k] = Math.round(lerp(g[pl][k], v, Math.min(1, f * 1.5)));
          break;
      }
    }
  }
  z.dirty = true;
}

// mouse
let drag = null, lastHit = -1;
const ring = $("ring");
function moveRing(e) {
  const r = cv.getBoundingClientRect(), s = +$("size").value;
  ring.style.display = "block";
  ring.style.width = ring.style.height = `${2 * s}px`;
  ring.style.left = `${e.clientX - r.left - s}px`; ring.style.top = `${e.clientY - r.top - s}px`;
}
function onDown(e) {
  if (!grid) return;
  cv.setPointerCapture(e.pointerId);
  const orbit = e.button === 2 || (e.button === 0 && e.altKey), pan = e.button === 1 || (e.button === 0 && e.ctrlKey && e.altKey), zoom = e.button === 2 && e.altKey;
  if (zoom) drag = { mode: "zoom", x: e.clientX, y: e.clientY };
  else if (pan) drag = { mode: "pan", x: e.clientX, y: e.clientY };
  else if (orbit) drag = { mode: "orbit", x: e.clientX, y: e.clientY };
  else if (e.button === 0 && tool === "shape") {
    const z = zones.get(current), r = cv.getBoundingClientRect(), h = nearestHandle(e.clientX - r.left, e.clientY - r.top);
    if (!z || !h) return;
    selGuide = h.gi; selectGuide();
    if (h.pi === 0) { redraw(); return; }
    guideUndo(z);
    drag = { mode: "shape", gi: h.gi, pi: h.pi, x: e.clientX, y: e.clientY, depth: h.depth }; light = true;
    redraw();
  }
  else if (e.button === 0 && tool === "guide") {
    const z = zones.get(current), r = cv.getBoundingClientRect(), c = pick(e.clientX - r.left, e.clientY - r.top);
    if (!z || c < 0) return;
    drag = { mode: "guide", path: [c] };
  }
  else if (e.button === 0) {
    const z = zones.get(current);
    const r = cv.getBoundingClientRect(), c = pick(e.clientX - r.left, e.clientY - r.top);
    if (!z || c < 0) return;
    undo.push(snap(z.groom)); if (undo.length > 30) undo.shift(); redo.length = 0;
    drag = { mode: "brush" }; lastHit = c; light = true;
    if (!["comb", "part"].includes(tool)) dab(z, c, null, e.shiftKey);
    redraw();
  }
}
function onMove(e) {
  moveRing(e);
  if (!drag) return;
  if (drag.mode === "orbit") { cam.yaw -= (e.clientX - drag.x) * 0.008; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + (e.clientY - drag.y) * 0.008)); }
  else if (drag.mode === "zoom") cam.dist *= Math.exp((e.clientX - drag.x - (e.clientY - drag.y)) * -0.005);
  else if (drag.mode === "pan") {
    const s = (2 * cam.dist * Math.tan(cam.fov / 2)) / cv.getBoundingClientRect().height, ey = eye();
    const f = [cam.target[0] - ey[0], cam.target[1] - ey[1], cam.target[2] - ey[2]], fl = Math.hypot(...f);
    const rt = [-f[2] / fl, 0, f[0] / fl], rl = Math.hypot(...rt) || 1, up = [0, 1, 0];
    for (let k = 0; k < 3; k++) cam.target[k] += (-(e.clientX - drag.x) * rt[k] / rl + (e.clientY - drag.y) * up[k]) * s;
  } else if (drag.mode === "guide") {
    const r = cv.getBoundingClientRect(), c = pick(e.clientX - r.left, e.clientY - r.top);
    if (c >= 0 && c !== drag.path[drag.path.length - 1]) drag.path.push(c);
  } else if (drag.mode === "shape") {
    shapeGuide(drag, e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX; drag.y = e.clientY;
  } else if (drag.mode === "brush") {
    const z = zones.get(current), r = cv.getBoundingClientRect(), c = pick(e.clientX - r.left, e.clientY - r.top);
    if (z && c >= 0 && c !== lastHit) {
      const a = [grid.pos[lastHit * 3], grid.pos[lastHit * 3 + 1], grid.pos[lastHit * 3 + 2]], b = [grid.pos[c * 3], grid.pos[c * 3 + 1], grid.pos[c * 3 + 2]];
      dab(z, c, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e.shiftKey);
      lastHit = c;
    }
  }
  if (!["brush", "guide", "shape"].includes(drag.mode)) { drag.x = e.clientX; drag.y = e.clientY; }
  redraw();
}
function onUp() {
  if (drag?.mode === "guide") makeGuide(drag.path);
  if (drag?.mode === "shape") { light = false; const z = zones.get(current); if (z) { z.dirty = true; saveGuides(z); } }
  if (drag?.mode === "brush") {
    light = false;
    const z = zones.get(current);
    if (z) { z.dirty = true; save(z); }
  }
  drag = null; redraw();
}

// ---------------------------------------------------------------- guide curves
let selGuide = -1, guideBuf = null, guideVerts = 0, handleBuf = null, handleCount = 0;
const K = 6;                                    // points per guide
const gpos = (c) => [grid.pos[c * 3], grid.pos[c * 3 + 1], grid.pos[c * 3 + 2]];
const gnrm = (c) => [grid.nrm[c * 3], grid.nrm[c * 3 + 1], grid.nrm[c * 3 + 2]];
function project(p) {
  const M = mvp(), x = M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], y = M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15];
  const r = cv.getBoundingClientRect();
  return w > 0 ? [(x / w * 0.5 + 0.5) * r.width, (1 - (y / w * 0.5 + 0.5)) * r.height, w] : null;
}
function makeGuide(path) {
  const z = zones.get(current);
  if (!z || path.length < 2) return;
  // the stroke on the skin, as K points evenly along it, just off the skin
  const P = path.map(gpos), acc = [0];
  for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
  const L = acc[acc.length - 1];
  if (L * unitMM < 1) return;
  const pts = [];
  for (let k = 0; k < K; k++) {
    const want = (L * k) / (K - 1);
    let i = 1; while (i < acc.length - 1 && acc[i] < want) i++;
    const a = (want - acc[i - 1]) / Math.max(1e-9, acc[i] - acc[i - 1]), q = [0, 1, 2].map((j) => P[i - 1][j] + (P[i][j] - P[i - 1][j]) * a);
    const nn = gnrm(path[Math.min(path.length - 1, i)]), off = (k ? 0.4 : 0.05) / unitMM;
    pts.push([q[0] + nn[0] * off, q[1] + nn[1] * off, q[2] + nn[2] * off]);
  }
  guideUndo(z);
  z.guides.push({ pts, n: gnrm(path[0]), reach: +$("reach").value });
  if ($("mirror").checked) z.guides.push({ pts: pts.map((p) => [2 * mid - p[0], p[1], p[2]]), n: (() => { const nn = gnrm(path[0]); return [-nn[0], nn[1], nn[2]]; })(), reach: +$("reach").value });
  selGuide = z.guides.length - 1;
  guidesChanged(z);
}
function guidesChanged(z) {
  z.frames = z.guides.map(guideFrame);
  z.dirty = true;
  selectGuide();
  saveGuides(z);
  redraw();
}
const guideHist = [];
function guideUndo(z) { guideHist.push({ id: z.id, guides: JSON.parse(JSON.stringify(z.guides)) }); if (guideHist.length > 40) guideHist.shift(); }
function selectGuide() {
  const z = zones.get(current), g = z && z.guides[selGuide];
  $("guideBox").style.display = g ? "" : "none";
  if (!g) return;
  $("greach").value = g.reach; $("greachV").textContent = g.reach + " mm";
  $("glift").value = 0; $("gliftV").textContent = "0°";
  liftBase = JSON.parse(JSON.stringify(g.pts));
}
let liftBase = null;
// The guide's points nearest a point on the screen (within 14 px).
function nearestHandle(x, y) {
  const z = zones.get(current);
  if (!z) return null;
  let best = null;
  z.guides.forEach((g, gi) => g.pts.forEach((p, pi) => {
    const s = project(p);
    if (!s) return;
    const d = Math.hypot(s[0] - x, s[1] - y);
    if (d < 14 && (!best || d < best.d - (pi > 0 ? 3 : 0))) best = { gi, pi, d, depth: s[2] };
  }));
  return best;
}
// Move a guide's point in the screen's plane, at its depth: the points after it follow, the ones
// between the root and it bend to meet it, the root stays on the skin.
function shapeGuide(dr, dx, dy) {
  const z = zones.get(current), g = z.guides[dr.gi];
  if (!g) return;
  const e = eye(), f = [cam.target[0] - e[0], cam.target[1] - e[1], cam.target[2] - e[2]], fl = Math.hypot(...f);
  const fw = f.map((v) => v / fl), right = [-fw[2], 0, fw[0]], rl = Math.hypot(...right) || 1;
  const rt = right.map((v) => v / rl), up = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]];
  const scale = (2 * dr.depth * Math.tan(cam.fov / 2)) / cv.getBoundingClientRect().height;
  const D = [0, 1, 2].map((k) => (dx * rt[k] - dy * up[k]) * scale);
  const mirror = $("mirror").checked ? z.guides.findIndex((o, i) => i !== dr.gi && Math.hypot(o.pts[0][0] - (2 * mid - g.pts[0][0]), o.pts[0][1] - g.pts[0][1], o.pts[0][2] - g.pts[0][2]) < 1e-3) : -1;
  for (const [gg, s] of [[g, 1], [mirror >= 0 ? z.guides[mirror] : null, -1]]) {
    if (!gg) continue;
    const Dm = [D[0] * s, D[1], D[2]];
    for (let j = 1; j < gg.pts.length; j++) {
      const k = j < dr.pi ? j / dr.pi : 1;
      for (let q = 0; q < 3; q++) gg.pts[j][q] += Dm[q] * k;
    }
  }
  z.frames = z.guides.map(guideFrame);
  z.dirty = true;
}
function drawGuides(M) {
  const z = zones.get(current);
  if (!z || !z.guides.length || !$("showGuides").checked) return;
  const lines = [], dots = [];
  z.guides.forEach((g, gi) => {
    const col = gi === selGuide ? [1, 0.75, 0.25] : [0.95, 0.45, 0.2];
    for (let k = 0; k + 1 < g.pts.length; k++) lines.push(...g.pts[k], ...col, ...g.pts[k + 1], ...col);
    g.pts.forEach((p, k) => dots.push(...p, ...(k === 0 ? [0.3, 0.8, 1] : col)));
  });
  gl.useProgram(lineProg);
  gl.uniformMatrix4fv(gl.getUniformLocation(lineProg, "uMVP"), false, M);
  gl.uniform1f(gl.getUniformLocation(lineProg, "uA"), 1);
  gl.disable(gl.DEPTH_TEST);
  const aP = gl.getAttribLocation(lineProg, "aP"), aC = gl.getAttribLocation(lineProg, "aC");
  for (const [data, mode, ps] of [[lines, gl.LINES, 1], [dots, gl.POINTS, tool === "shape" ? 9 : 5]]) {
    const buf = mode === gl.LINES ? (guideBuf ||= gl.createBuffer()) : (handleBuf ||= gl.createBuffer());
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC, 3, gl.FLOAT, false, 24, 12);
    gl.uniform1f(gl.getUniformLocation(lineProg, "uPS"), ps);
    gl.drawArrays(mode, 0, data.length / 6);
  }
  gl.enable(gl.DEPTH_TEST);
}
let guideTimer = 0;
function saveGuides(z) {
  clearTimeout(guideTimer);
  guideTimer = setTimeout(async () => {
    try {
      const r = await fetch(`/api/hairgroom?d=${encodeURIComponent(DIR)}&file=${z.id}.guides.json`, { method: "POST", body: JSON.stringify({ guides: z.guides }) });
      if (!r.ok) throw new Error((await r.json()).error || r.status);
      status(`${z.label || z.id}: ${z.guides.length} guide${z.guides.length === 1 ? "" : "s"} saved.` + ($("auto").checked ? " Sending to Painter…" : " Send to Painter to bake them."));
      if ($("auto").checked) send();
    } catch (e) { status(`Could not save the guides: ${e.message}`); }
  }, 300);
}

// ---------------------------------------------------------------- saving
let saveTimer = 0;
function save(z, then) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const r = await fetch(`/api/hairgroom?d=${encodeURIComponent(DIR)}&file=${z.id}.bin`, { method: "POST", body: writeGroom(z.groom) });
      if (!r.ok) throw new Error((await r.json()).error || r.status);
      status(`${z.label || z.id}: groom saved.` + ($("auto").checked ? " Sending to Painter…" : " Send to Painter to bake it."));
      if ($("auto").checked) send();
      then && then();
    } catch (e) { status(`Could not save the groom: ${e.message}`); }
  }, 250);
}
async function send() {
  try {
    const r = await fetch(`/api/hairgroom?d=${encodeURIComponent(DIR)}&file=bake.json`, { method: "POST", body: JSON.stringify({ n: Date.now(), zone: current }) });
    if (!r.ok) throw new Error((await r.json()).error || r.status);
    status("Sent: Painter is baking the hair with this groom.");
  } catch (e) { status(`Could not reach Painter's panel: ${e.message}`); }
}

// ---------------------------------------------------------------- curves out (USD)
async function exportCurves() {
  const which = $("expZones").value === "all" ? [...zones.values()] : [zones.get(current)];
  const frac = +$("expDens").value / 100, segs = +$("expPts").value;
  status("Growing the curves…");
  await new Promise((r) => setTimeout(r, 20));
  const f = (x) => (Math.round(x * 1e5) / 1e5).toString();
  const parts = [`#usda 1.0\n(\n    defaultPrim = "hair"\n    metersPerUnit = ${unitMM / 1000}\n    upAxis = "Y"\n)\n\ndef Xform "hair"\n{\n`];
  let total = 0;
  for (const z of which) {
    const s = grow(z, frac, segs);
    if (!s.n) continue;
    total += s.n;
    const name = z.id.replace(/[^A-Za-z0-9_]/g, "_");
    parts.push(`    def BasisCurves "${name}"\n    {\n        uniform token type = "linear"\n        uniform token wrap = "nonperiodic"\n`);
    parts.push(`        int[] curveVertexCounts = [${s.counts.join(", ")}]\n`);
    const P = [];
    for (let i = 0; i < s.pts.length; i += 3) P.push(`(${f(s.pts[i])}, ${f(s.pts[i + 1])}, ${f(s.pts[i + 2])})`);
    parts.push(`        point3f[] points = [${P.join(", ")}]\n`);
    // width per point: full at the root, thin at the tip
    const W = [];
    s.counts.forEach((cnt, ci) => { for (let j = 0; j < cnt; j++) W.push(f(s.width[ci] * (1 - 0.75 * (j / (cnt - 1)) ** 2))); });
    parts.push(`        float[] widths = [${W.join(", ")}] (\n            interpolation = "vertex"\n        )\n`);
    const C = [];
    for (let i = 0; i < s.col.length; i += 3) C.push(`(${f(s.col[i])}, ${f(s.col[i + 1])}, ${f(s.col[i + 2])})`);
    parts.push(`        color3f[] primvars:displayColor = [${C.join(", ")}] (\n            interpolation = "uniform"\n        )\n    }\n`);
  }
  parts.push("}\n");
  const file = ($("expZones").value === "all" ? "hair_all" : `hair_${current}`) + ".usda";
  status(`Writing ${total.toLocaleString()} curves…`);
  try {
    const r = await fetch(`/api/hairgroom?d=${encodeURIComponent(DIR)}&file=${file}`, { method: "POST", body: new Blob(parts) });
    if (!r.ok) throw new Error((await r.json()).error || r.status);
    status(`${total.toLocaleString()} curves written to exports/_painter_hair/${DIR}/groom/${file} (USD, units ${unitMM / 1000} m).`);
  } catch (e) { status(`Could not write the curves: ${e.message}`); }
}

// ---------------------------------------------------------------- wiring
cvSetup();
function cvSetup() {
  const c = $("c");
  c.addEventListener("pointerdown", onDown);
  c.addEventListener("pointermove", onMove);
  c.addEventListener("pointerup", onUp);
  c.addEventListener("pointerleave", () => { ring.style.display = "none"; });
  c.addEventListener("contextmenu", (e) => e.preventDefault());
  c.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist *= Math.exp(e.deltaY * 0.001); redraw(); }, { passive: false });
}
for (const [id, fmt] of [["size", (v) => v], ["strength", (v) => v], ["shown", (v) => v + "%"], ["expDens", (v) => v + "%"], ["expPts", (v) => v]]) {
  const el = $(id), out = $(id + "V");
  el.addEventListener("input", () => { out.textContent = fmt(el.value); if (id === "shown") redraw(); });
}
$("others").onchange = $("showZone").onchange = redraw;
$("zone").onchange = () => { selectZone($("zone").value); frameZone(); };
$("send").onclick = () => { const z = zones.get(current); if (z) save(z, send); };
$("export").onclick = exportCurves;
$("reach").oninput = () => { $("reachV").textContent = $("reach").value + " mm"; };
$("greach").oninput = () => {
  const z = zones.get(current), g = z && z.guides[selGuide];
  $("greachV").textContent = $("greach").value + " mm";
  if (g) { g.reach = +$("greach").value; z.dirty = true; redraw(); }
};
$("greach").onchange = () => { const z = zones.get(current); if (z) guidesChanged(z); };
$("glift").oninput = () => {
  // turn the whole guide up off the skin about its root, by the slider's angle
  const z = zones.get(current), g = z && z.guides[selGuide];
  $("gliftV").textContent = $("glift").value + "\u00b0";
  if (!g || !liftBase) return;
  const f = guideFrame({ pts: liftBase, n: g.n }), a = (+$("glift").value * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  g.pts = f.local.map((l) => {
    const x = l[0] * ca - l[2] * sa, zz = l[0] * sa + l[2] * ca;
    return [0, 1, 2].map((k) => f.root[k] + f.t[k] * x + f.b[k] * l[1] + f.n[k] * zz);
  });
  z.frames = z.guides.map(guideFrame); z.dirty = true; light = true; redraw();
};
$("glift").onchange = () => { light = false; const z = zones.get(current); if (z) { liftBase = JSON.parse(JSON.stringify(z.guides[selGuide]?.pts || [])); $("glift").value = 0; $("gliftV").textContent = "0\u00b0"; guidesChanged(z); } };
$("gdelete").onclick = () => { const z = zones.get(current); if (z && z.guides[selGuide]) { guideUndo(z); z.guides.splice(selGuide, 1); selGuide = -1; guidesChanged(z); } };
$("showGuides").onchange = redraw;
$("resetZone").onclick = () => {
  const z = zones.get(current);
  if (!z || !confirm(`Reset the groom of ${z.label || z.id} to how it grows?`)) return;
  undo.push(snap(z.groom)); z.groom = emptyGroom(G); z.cells = null; prepare(z); z.dirty = true; save(z); redraw();
};
window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
  const z = zones.get(current);
  if (e.key === "f" || e.key === "F") frameZone();
  else if ((e.key === "Delete" || e.key === "Backspace") && z && z.guides[selGuide]) { guideUndo(z); z.guides.splice(selGuide, 1); selGuide = -1; guidesChanged(z); }
  else if (z && (e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z") && ["guide", "shape"].includes(tool) && guideHist.length) {
    const h = guideHist.pop(), zz = zones.get(h.id);
    if (zz) { zz.guides = h.guides; selGuide = -1; guidesChanged(zz); }
  }
  else if (e.key === "[") { $("size").value = Math.max(4, +$("size").value / 1.2); $("sizeV").textContent = $("size").value; }
  else if (e.key === "]") { $("size").value = Math.min(300, +$("size").value * 1.2); $("sizeV").textContent = $("size").value; }
  else if (z && (e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z") && undo.length) { redo.push(snap(z.groom)); restore(z.groom, undo.pop()); z.dirty = true; save(z); redraw(); }
  else if (z && (e.ctrlKey || e.metaKey) && (e.key === "y" || e.key === "Y") && redo.length) { undo.push(snap(z.groom)); restore(z.groom, redo.pop()); z.dirty = true; save(z); redraw(); }
});
load().catch((e) => { console.error(e); $("msg").textContent = `Could not open the groom: ${e.message}`; });
