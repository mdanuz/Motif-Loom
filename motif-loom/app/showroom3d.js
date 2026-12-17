// The showroom: rugs hanging on a rack of swinging arms, as a carpet shop shows them. The front rug
// faces you; turning to the next swings it aside like a page. The rugs are the 3D view's own model,
// pile, bound edge and knotted fringe (viewer3d.js, fringe3d.js), hung by bending the flat rug over
// the arm in the vertex shader, so everything on it goes along.

import { VS, FS, buildMesh, mat, rugYarn, floorOf } from "./viewer3d.js";
import { STRIDE, VS_DEPTH, FS_DEPTH, SHADOW_GLSL, ROOM_GLSL, VS_YARN, FS_YARN, VS_FUZZ, FS_FUZZ } from "./fringe3d.js";

// A change to a shared shader that must find its place, so a later edit there cannot pass unseen.
const swap = (src, ...pairs) => pairs.reduce((s, [a, b]) => {
  if (!s.includes(a)) throw new Error("Showroom shader: missing " + a);
  return s.split(a).join(b);
}, src);

// The flat rug (length along x, across z, pile up y) hung over an arm along X: a little of it goes
// over the arm and down the back, the rest falls in front; below uHang.y it folds away behind.
// uHang: x of the arm's front on the rug, drop in front, arm radius, fold radius.
// uEnd: the rug's end, where a folded-up hem's fringe falls back down.
// uMove: swing of the hem (per length of arm), twist, ripple, ripple's place. uArm: arm out to the rug.
const BEND = `
uniform vec4 uHang; uniform vec4 uMove; uniform float uArm; uniform float uEnd;
float swayAt(float X, float Y) {
  float d = max(-Y, 0.0);
  float rip = sin(X * 3.4 + uMove.w) + 0.5 * sin(X * 6.9 + 1.3 + uMove.w * 1.7);
  return uMove.x * d * d * (0.35 + 0.65 * (X + uArm)) + uMove.y * X * d + uMove.z * rip * smoothstep(0.05, 1.9, d);
}
void hangAt(float s, out vec2 c, out vec2 n) {
  float R = uHang.z, H = uHang.y, f = uHang.w;
  if (s < -3.14159265 * R) { c = vec2(s + 3.14159265 * R, -R); n = vec2(0.0, -1.0); }
  else if (s < 0.0) { float a = -s / R; n = vec2(sin(a), cos(a)); c = n * R; }
  else if (s < H) { c = vec2(-s, R); n = vec2(0.0, 1.0); }
  else if (s < H + 3.14159265 * f) { float a = (s - H) / f; n = vec2(-sin(a), cos(a)); c = vec2(-H, R - f) + n * f; }
  else {
    float z = R - 2.0 * f, up = s - H - 3.14159265 * f, e = max(uEnd - H - 3.14159265 * f, 0.0);
    c = up > e ? vec2(-H + e - (up - e), z - 0.02 - 0.03 * smoothstep(0.0, 0.1, up - e)) : vec2(-H + up, z); n = vec2(0.0, -1.0);
  }
}
vec3 hangDir(vec3 v, vec2 n) { vec2 al = vec2(-n.y, n.x); return vec3(v.z, -v.x * al + v.y * n); }
void bend(inout vec3 p, inout vec3 n, inout vec3 t, inout vec3 b) {
  vec2 c, m; hangAt(uHang.x - p.x, c, m);
  vec3 q = vec3(p.z, c + m * p.y);
  n = hangDir(n, m); t = hangDir(t, m); b = hangDir(b, m);
  float g = swayAt(q.x, q.y), e = 0.004, gx = (swayAt(q.x + e, q.y) - g) / e, gy = (swayAt(q.x, q.y + e) - g) / e;
  n = normalize(vec3(n.x - gx * n.z, n.y - gy * n.z, n.z));
  t.z += gx * t.x + gy * t.y; b.z += gx * b.x + gy * b.y;
  p = vec3(q.xy, q.z + g);
}
void main`;
const hung = (vs, call) => swap(vs, ["void main", BEND], ["/*BEND*/", call]);
const UP = ["normalize(uModel[1].xyz)", "vec3(0.0, 1.0, 0.0)"];
// No glazing bars or footsteps on rugs that hang: there they would read as stains.
const CLEAR = ["* bars;", ";"], NEW = ["s -= 0.55 *", "s -= 0.0 *"];

const VS_ROOM = `
attribute vec3 aP; attribute vec3 aN; attribute float aK; uniform mat4 uProj; uniform mat4 uView;
varying vec3 vP; varying vec3 vN; varying float vK;
void main() { vP = aP; vN = aN; vK = aK; gl_Position = uProj * uView * vec4(aP, 1.0); }`;
// aK: 0 floor, 1 wall, 2 skirting, 3 steel.
const FS_ROOM = `
precision highp float;
uniform vec3 uL; uniform vec3 uCam; uniform sampler2D tFC; uniform sampler2D tFR; uniform float uReady; uniform vec3 uAvg;
uniform float uSize; uniform float uJoint; uniform float uPolish; uniform float uFloorY; uniform float uWallZ;
varying vec3 vP; varying vec3 vN; varying float vK;
${SHADOW_GLSL}${ROOM_GLSL}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 N = normalize(vN), V = normalize(uCam - vP), L = normalize(uL), up = vec3(0.0, 1.0, 0.0), alb;
  float gloss = 0.0, rough = 0.6, metal = 0.0, ao = 1.0;
  float wallD = vP.z - uWallZ, floorD = vP.y - uFloorY;
  if (vK < 0.5) {
    vec2 m = vP.zx * 0.68, uv = m / uSize; float joint = 1.0; // 0.68 m to the unit: a 190 cm rug is 2.8
    if (uJoint > 0.0) {
      vec2 c = floor(m / uJoint), f = fract(m / uJoint) * uJoint, e = min(f, uJoint - f);
      uv += vec2(h1(c), h1(c + 7.3)) * 3.0; joint = mix(0.72, 1.0, smoothstep(0.0006, 0.0022, min(e.x, e.y)));
    }
    alb = uReady > 0.5 ? pow(texture2D(tFC, uv).rgb, vec3(2.2)) : pow(uAvg, vec3(2.2)); alb *= joint;
    rough = uReady > 0.5 ? texture2D(tFR, uv).r : 0.6; gloss = (1.0 - rough) * (0.25 + uPolish);
    ao = 0.45 + 0.55 * smoothstep(0.0, 0.5, wallD);
  } else if (vK < 1.5) {
    // Limewashed plaster: soft clouds and a faint trowelled relief.
    vec2 q = vP.xy + vP.z * 0.7;
    alb = vec3(0.70, 0.655, 0.58) * (0.9 + 0.13 * vn(q * 1.7) + 0.07 * vn(q * 6.0));
    vec2 b = vec2(vn(q * 9.0 + 3.0) - vn(q * 9.0 + vec2(3.12, 3.0)), vn(q * 9.0 + 3.0) - vn(q * 9.0 + vec2(3.0, 3.12)));
    N = normalize(N + vec3(b * 0.35, 0.0));
    ao = 0.6 + 0.4 * smoothstep(0.0, 0.7, floorD);
  } else if (vK < 2.5) { alb = vec3(0.66, 0.64, 0.6); gloss = 0.2; ao = 0.55 + 0.45 * smoothstep(0.0, 0.08, floorD); }
  else { alb = vec3(0.055, 0.052, 0.05); metal = 1.0; gloss = 0.7; rough = 0.35; }
  float sun = lightSoft(vP + N * (vK > 2.5 ? 0.02 : 0.006), vK > 2.5 ? 0.004 : 0.0012), pl = pool(vP * 0.75, up, L), ndl = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V), key = KEY * pl * sun;
  vec3 col = alb * (ndl * key * 0.95 + roomFill(N, up, L) * ao * mix(0.75, 1.0, sun));
  col += key * gloss * pow(max(dot(N, H), 0.0), mix(14.0, 160.0, gloss)) * (0.12 + 0.9 * metal) * step(0.0, dot(N, L));
  // What a floor or the steel reflects of the room: pale above, the rugs' dark low down.
  vec3 R = reflect(-V, N); float fr = 0.04 + 0.6 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  col += mix(vec3(0.1, 0.085, 0.07), vec3(0.42, 0.41, 0.39), smoothstep(-0.3, 0.7, R.y)) * gloss * mix(fr * 0.5 * ao, 0.32, metal);
  // The room falls off into shade away from the window's light.
  col *= mix(0.5, 1.0, smoothstep(6.5, 1.8, length(vP.xy * vec2(0.85, 1.0))));
  gl_FragColor = vec4(pow(aces(col), vec3(1.0 / 2.2)), 1.0);
}`;

const ARM_R = 0.034, FOLD_R = 0.05, STEP = [0.075, -0.115], ARM_Y = 1.12, FLOOR_AT = -1.78, WALL_AT = -1.75, TURNED = -2.62;
const HOME = 4.9; // how far back the eye stands
const L0 = (() => { const v = [0.5, 0.62, 0.78], l = Math.hypot(...v); return v.map((x) => x / l); })();
const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const lin = (c) => [1, 3, 5].map((o) => (parseInt(c.slice(o, o + 2), 16) / 255) ** 2.2);

// canvas: where to draw. onFront(i): the front rug changed. Rugs are given as
// { maps: { n, alb, nrm, dir, orm, relief }, view } with view as the 3D viewer takes it.
export function createShowroom(canvas, { onFront } = {}) {
  const gl = canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  gl.getExtension("OES_element_index_uint");
  const depthTex = gl.getExtension("WEBGL_depth_texture"), aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const U = {}, A = {};
    return { p, U: (n) => (n in U ? U[n] : (U[n] = gl.getUniformLocation(p, n))), A: (n) => (n in A ? A[n] : (A[n] = gl.getAttribLocation(p, n))) };
  };
  const inWorld = ["vM + normalize((vec4(N, 0.0) * uModel).xyz) * uR * 0.6", "vM + N * uR * 0.9"];
  const P = {
    rug: program(hung(VS, "bend(p, n, t, b);"), swap(FS, ["const float PI", SHADOW_GLSL + "\nconst float PI"], UP, CLEAR, NEW,
      ["float sun = 1.0, nap", "float sun = lightAt(vP + Ng * 0.014, 5.0, 0.0012), nap"],
      // The back of a rug: the knots show through, flat and a little dull.
      ["  vec3 alb = pow(base.rgb, vec3(2.2));\n", "  vec3 alb = pow(base.rgb, vec3(2.2));\n  if (uBack > 0.5) { vec2 k = vRaw * uTuft * 0.5; alb = mix(vec3(dot(alb, vec3(0.3, 0.5, 0.2))), alb, 0.72) * (0.62 + 0.2 * h1(floor(k))); }\n"],
      ["uniform float uRelief;", "uniform float uBack; uniform float uRelief;"])),
    yarn: program(swap(hung(VS_YARN, "vec3 b0 = t; bend(p, n, t, b0);"), ["vM = aP;", "vM = w.xyz;"]), swap(FS_YARN, UP, CLEAR, inWorld)),
    fuzz: program(hung(VS_FUZZ, "vec3 t0 = n, b0 = n; bend(p, n, t0, b0);"), FS_FUZZ),
    depth: program(swap(hung(VS_DEPTH, "vec3 n0 = vec3(0.0, 1.0, 0.0), t0 = n0, b0 = n0; bend(p, n0, t0, b0); p = (uModel * vec4(p, 1.0)).xyz;"), ["uniform mat4 uS;", "uniform mat4 uS; uniform mat4 uModel;"]), FS_DEPTH),
    depthRoom: program(VS_DEPTH, FS_DEPTH),
    room: program(VS_ROOM, swap(FS_ROOM, CLEAR)),
    blit: program("attribute vec2 aP; varying vec2 vU; void main() { vU = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }",
      "precision highp float; uniform sampler2D tF; varying vec2 vU; void main() { gl_FragColor = vec4(texture2D(tF, vU).rgb, 1.0); }"),
  };
  const buf = (d, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
  let live = [];
  const use = (p) => { gl.useProgram(p.p); for (const l of live) gl.disableVertexAttribArray(l); live = []; };
  const attrs = (p, b, stride, list) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    for (const [n, size, o] of list) {
      const l = p.A(n);
      if (l < 0) continue;
      gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, o);
      if (!live.includes(l)) live.push(l);
    }
  };
  function texture(w, h, data, mips, format = gl.RGBA, type = gl.UNSIGNED_BYTE) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    if (data instanceof HTMLImageElement) gl.texImage2D(gl.TEXTURE_2D, 0, format, format, type, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, format, type, data);
    const wrap = mips ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    if (mips) { gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mips ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  }
  const blank = texture(1, 1, new Uint8Array([0, 0, 0, 0]), false);
  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const maxN = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  // Something to draw into, with depth fine enough for the pile's layers.
  function target(w, h, smooth) {
    const t = { w, h, tex: texture(w, h, null, false), fb: gl.createFramebuffer(), z: null, rb: null };
    if (smooth) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }
    if (depthTex) t.z = texture(w, h, null, false, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    if (t.z) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.z, 0);
    else {
      t.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.rb);
    }
    t.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return t;
  }
  const freeTarget = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteTexture(t.z); gl.deleteRenderbuffer(t.rb); gl.deleteFramebuffer(t.fb); } };

  // ---- The rugs ----
  let rugs = [], cur = 0, meshes = new Map();
  const cam = { yaw: 0.1, pitch: 0.03, dist: HOME, x: 0, y: 0 }, goal = { ...cam };
  const look = { floorKind: "oak", floorScale: 1 };
  let glide = 0, tx = 0, open = 0, openTo = 0;
  function meshOf(v) {
    const kind = v.rugRatio ? `rect:${v.rugRatio.toFixed(3)}:${(v.rugFringe || 0).toFixed(3)}:0:0` : `rugDecal:0:${(v.rugFringe || 0).toFixed(3)}`;
    const key = kind + "|" + (v.rugWarp ? v.rugWarpKey : "");
    if (!meshes.has(key)) {
      const m = buildMesh(kind, v.rugWarp || null), o = { ranges: m.ranges };
      for (const k of ["P", "N", "T", "B", "UV", "G", "RW"]) o[k] = buf(m[k]);
      o.I = buf(m.I, gl.ELEMENT_ARRAY_BUFFER);
      meshes.set(key, o);
    }
    return meshes.get(key);
  }
  function makeRug({ maps, view: v }) {
    v = { ...v, rugWave: 0, rugCurl: 0 };
    const rect = v.rugRatio > 0, A = rect ? 1.4 : 1.3, B = rect ? A * v.rugRatio : A;
    const body = rect ? A - (v.rugFringe || 0) * B : A * (1 - (v.rugFringe || 0));
    const rug = { v, mesh: meshOf(v), half: B, body, reach: A, tex: ["alb", "nrm", "dir", "orm"].map((k) => texture(maps.n, maps.n, maps[k], true)),
      relief: maps.relief ? texture(maps.n, maps.n, maps.relief, true) : null, angle: 0, from: 0, to: 0, t: 1, wait: 0, sway: 0, vel: 0, yarn: null, seen: 0, phase: Math.random() * 6 };
    return rug;
  }
  // The yarn is heavy: built when a rug first needs it, and dropped again for the least recent.
  let clock = 0;
  function yarnOf(rug) {
    rug.seen = ++clock;
    if (rug.yarn) return rug.yarn;
    const { g, bd } = rugYarn(rug.v);
    rug.yarn = { V: buf(g.V), I: buf(g.I, gl.ELEMENT_ARRAY_BUFFER), F: buf(g.F), n: g.I.length, nf: g.F.length / 8, r: g.r, bV: buf(bd.V), bI: buf(bd.I, gl.ELEMENT_ARRAY_BUFFER), bn: bd.I.length, br: bd.r };
    const kept = rugs.filter((r, i) => r.yarn && !near(i));
    if (kept.length > 2) dropYarn(kept.reduce((a, b) => (b.seen < a.seen ? b : a)));
    return rug.yarn;
  }
  function dropYarn(r) { if (r.yarn) { for (const k of ["V", "I", "F", "bV", "bI"]) gl.deleteBuffer(r.yarn[k]); r.yarn = null; } }
  function freeRug(r) { dropYarn(r); r.tex.forEach((t) => gl.deleteTexture(t)); if (r.relief) gl.deleteTexture(r.relief); }
  const armLen = () => Math.max(1.4, ...rugs.map((r) => 2 * r.half)) + 0.16;
  // Where the arm i is hinged, and the matrix that carries its rug.
  const hinge = (i) => [-armLen() / 2 + (i - glide) * STEP[0], ARM_Y, (i - glide) * STEP[1]];
  const outOf = (r) => armLen() - r.half - 0.04;
  function place(r, i) {
    const h = hinge(i);
    return mat.mul(mat.mul(mat.trans(...h), mat.rotY(r.angle)), mat.trans(outOf(r), 0, 0));
  }
  const centreOf = (r) => -armLen() / 2 + outOf(r);

  // ---- Steel, walls and floor (world space; rebuilt as the arms move) ----
  const roomBuf = gl.createBuffer(), still = [];
  const quad = (out, a, b, c, d, n, k) => { for (const p of [a, b, c, a, c, d]) out.push(...p, ...n, k); };
  {
    const x = 9, z0 = WALL_AT, z1 = 8, y0 = FLOOR_AT, y1 = 5, s = 0.17, d = 0.03;
    quad(still, [-x, y0, z1], [x, y0, z1], [x, y0, z0], [-x, y0, z0], [0, 1, 0], 0);
    quad(still, [-x, y0, z0], [x, y0, z0], [x, y1, z0], [-x, y1, z0], [0, 0, 1], 1);
    quad(still, [-x, y0, z0 + d], [x, y0, z0 + d], [x, y0 + s, z0 + d], [-x, y0 + s, z0 + d], [0, 0, 1], 2);
    quad(still, [-x, y0 + s, z0 + d], [x, y0 + s, z0 + d], [x, y0 + s, z0], [-x, y0 + s, z0], [0, 1, 0], 2);
  }
  function tube(out, a, b, r, sides = 14) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map((x) => x / l);
    const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let u = cr(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t); const ul = Math.hypot(...u); u = u.map((x) => x / ul);
    const w = cr(t, u), ring = [];
    for (let i = 0; i <= sides; i++) { const q = (i / sides) * Math.PI * 2; ring.push([0, 1, 2].map((k) => u[k] * Math.cos(q) + w[k] * Math.sin(q))); }
    const at = (c, n) => [c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r];
    for (let i = 0; i < sides; i++) {
      const n0 = ring[i], n1 = ring[i + 1];
      for (const [c, n] of [[a, n0], [b, n0], [b, n1], [a, n0], [b, n1], [a, n1]]) out.push(...at(c, n), ...n, 3);
      out.push(...b, ...t, 3, ...at(b, n0), ...t, 3, ...at(b, n1), ...t, 3);
    }
  }
  function buildRoom() {
    const out = still.slice(), n = rugs.length, len = armLen();
    const a = hinge(-1.2), b = hinge(Math.max(n, 2) + 0.2), y = ARM_Y + 0.1;
    if (n) {
      tube(out, [a[0], y, a[2]], [b[0], y, b[2]], 0.026);
      for (const h of [a, b]) tube(out, [h[0], y, h[2]], [h[0], 5, h[2]], 0.014, 10); // hung from the ceiling
      rugs.forEach((r, i) => {
        const h = hinge(i), c = Math.cos(r.angle), s = Math.sin(r.angle);
        tube(out, [h[0], ARM_Y - 0.03, h[2]], [h[0], y, h[2]], 0.016, 10);
        tube(out, h, [h[0] + c * len, ARM_Y, h[2] - s * len], ARM_R - 0.012);
      });
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, roomBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.DYNAMIC_DRAW);
    return { still: still.length / 7, all: out.length / 7 };
  }
  const floors = new Map();
  function floorTex(key) {
    if (floors.has(key)) return floors.get(key);
    const t = { c: blank, r: blank, ready: false }; let n = 0;
    floors.set(key, t);
    for (const [k, f] of [["c", "_c.jpg"], ["r", "_r.jpg"]]) {
      const img = new Image();
      img.onload = () => { t[k] = texture(0, 0, img, true); if (++n === 2) { t.ready = true; wake(); } };
      img.src = new URL(`./floors/${key}${f}`, import.meta.url).href;
    }
    return t;
  }

  // ---- Drawing ----
  const shMat = (() => {
    // The window's view of the rack: an upright box along the light.
    const f = L0, half = 3.5, deep = 5, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const r0 = cr([0, 1, 0], f), l = Math.hypot(...r0), r = r0.map((x) => x / l), u = cr(f, r);
    return new Float32Array([r[0] / half, u[0] / half, -f[0] / deep, 0, r[1] / half, u[1] / half, -f[1] / deep, 0, r[2] / half, u[2] / half, -f[2] / deep, 0, 0, 0, 0, 1]);
  })();
  let shadow = null, shadowFine = null, fine = null, quadBuf = null, room = { still: 0, all: 0 };
  // Which rugs show enough to need their layers of pile, and their fringe.
  // The first rug is the one you see of those turned aside; on a long jump the far ones go by too fast.
  const near = (i) => i === 0 || Math.abs(i - cur) < 2 || (rugs[i].t < 1 && Math.abs(i - cur) < 4);
  function hangUniforms(p, r, i) {
    const over = Math.PI * ARM_R + 0.06, x0 = r.body - over, len = 2 * r.body - over;
    const drop = 0.75 * 2 * r.body + (i === cur ? ease(open) : 0) * (len + 2 - 0.75 * 2 * r.body);
    // Opened out, a rug hangs to its own full length, fringe and all.
    gl.uniform4f(p.U("uHang"), x0, Math.max(0.2, drop), ARM_R + 0.011, FOLD_R);
    gl.uniform4f(p.U("uMove"), r.sway, r.sway * 0.25, 0.015, r.phase);
    gl.uniform1f(p.U("uArm"), outOf(r)); gl.uniform1f(p.U("uEnd"), len + 0.016);
  }
  function drawShadow(t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); gl.disable(gl.BLEND);
    gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let p = P.depthRoom; use(p); gl.uniformMatrix4fv(p.U("uS"), false, shMat);
    attrs(p, roomBuf, 28, [["aP", 3, 0]]); gl.drawArrays(gl.TRIANGLES, room.still, room.all - room.still);
    p = P.depth; use(p); gl.uniformMatrix4fv(p.U("uS"), false, shMat);
    rugs.forEach((r, i) => {
      gl.uniformMatrix4fv(p.U("uModel"), false, place(r, i)); hangUniforms(p, r, i);
      attrs(p, r.mesh.P, 12, [["aP", 3, 0]]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.mesh.I);
      for (const q of r.mesh.ranges) if (q.relief !== 2) gl.drawElements(gl.TRIANGLES, q.count, gl.UNSIGNED_INT, q.start * 4);
      if (near(i) && r.yarn?.n) { attrs(p, r.yarn.V, STRIDE * 4, [["aP", 3, 0]]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.yarn.I); gl.drawElements(gl.TRIANGLES, r.yarn.n, gl.UNSIGNED_INT, 0); }
    });
    gl.enable(gl.BLEND);
  }
  const shadowOn = (p, t, unit) => { bind(unit, t.tex); gl.uniform1i(p.U("tSh"), unit); gl.uniformMatrix4fv(p.U("uS"), false, shMat); gl.uniform1f(p.U("uShOn"), 1); gl.uniform1f(p.U("uShT"), 1 / t.w); };
  function camera(w, h) {
    const proj = mat.persp(0.62, w / h, 0.1, 30), rot = mat.mul(mat.rotX(cam.pitch), mat.rotY(-cam.yaw)), at = [tx + cam.x, cam.y - 0.08 - 0.3 * ease(open), 0];
    const vw = mat.mul(mat.trans(0, 0, -cam.dist), mat.mul(rot, mat.trans(-at[0], -at[1], -at[2])));
    const eye = [0, 1, 2].map((k) => at[k] + rot[k * 4 + 2] * cam.dist);
    return { proj, vw, eye };
  }
  function drawRug(r, i, c, sh) {
    const v = r.v, p = P.rug, M = place(r, i), rep = v.rugSize || 1, width = 2 * r.reach, perCm = width / Math.max(30, v.rugCm || 190);
    use(p);
    ["tAlb", "tNrm", "tDir", "tOrm", "tLoft", "tOver", "tGroom"].forEach((n, k) => gl.uniform1i(p.U(n), k));
    r.tex.forEach((t, k) => bind(k, t)); bind(4, r.relief || blank); bind(5, blank); bind(6, blank); shadowOn(p, sh, 7);
    gl.uniformMatrix4fv(p.U("uProj"), false, c.proj); gl.uniformMatrix4fv(p.U("uView"), false, c.vw); gl.uniformMatrix4fv(p.U("uModel"), false, M);
    gl.uniform2f(p.U("uRep"), rep, rep); gl.uniform2f(p.U("uOff"), 0.5, 0.5);
    gl.uniform3fv(p.U("uL"), L0); gl.uniform3fv(p.U("uCam"), c.eye);
    for (const [n, x] of [["uOrtho", 0], ["uExposure", 1], ["uDecal", 1], ["uOver", 0], ["uGroom", 0], ["uGMax", 1], ["uFurLen", 0], ["uShell", 0], ["uRoom", 1], ["uBack", 0]]) gl.uniform1f(p.U(n), x);
    gl.uniform1f(p.U("uPicCm"), width / rep / perCm);
    const tuft = v.tufts; gl.uniform2f(p.U("uTuft"), tuft ? tuft[0] : 0, tuft ? tuft[1] : 0);
    gl.uniform1f(p.U("uTuftPx"), tuft ? ((canvas.height * c.proj[5]) / 2) * (width / rep / tuft[0]) : 0);
    hangUniforms(p, r, i);
    const m = r.mesh, piled = r.relief && near(i), yarn = near(i) ? yarnOf(r) : r.yarn; // may bind buffers: before the mesh's own
    attrs(p, m.P, 0, [["aP", 3, 0]]); attrs(p, m.N, 0, [["aN", 3, 0]]); attrs(p, m.T, 0, [["aT", 3, 0]]); attrs(p, m.B, 0, [["aB", 3, 0]]);
    attrs(p, m.UV, 0, [["aUV", 2, 0]]); attrs(p, m.G, 0, [["aG", 2, 0]]); attrs(p, m.RW, 0, [["aRaw", 2, 0]]);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.I);
    m.ranges.forEach((q, k) => {
      if (q.relief === 2 && (yarn?.n || !near(i))) return; // the drawn fringe: real yarn takes its place
      gl.uniform1f(p.U("uBack"), k === 2 ? 1 : 0); // top, rim, underside, then any fringe
      gl.uniform1f(p.U("uRelief"), piled && tuft && q.relief === 1 ? 0.6 * perCm : 0);
      gl.drawElements(gl.TRIANGLES, q.count, gl.UNSIGNED_INT, q.start * 4);
    });
    gl.uniform1f(p.U("uBack"), 0);
    if (piled) {
      gl.uniform1f(p.U("uRelief"), 0.6 * perCm);
      const SH = 28, q = m.ranges[0];
      for (let k = 1; k <= SH; k++) { gl.uniform1f(p.U("uShell"), k / SH); gl.drawElements(gl.TRIANGLES, q.count, gl.UNSIGNED_INT, q.start * 4); }
    }
    if (!yarn) return;
    const yarnPass = (y, fuzz) => {
      use(y);
      gl.uniformMatrix4fv(y.U("uProj"), false, c.proj); gl.uniformMatrix4fv(y.U("uView"), false, c.vw); gl.uniformMatrix4fv(y.U("uModel"), false, M);
      gl.uniform3fv(y.U("uL"), L0); gl.uniform3fv(y.U("uCam"), c.eye); gl.uniform1f(y.U("uPx"), (canvas.height * c.proj[5]) / 2); hangUniforms(y, r, i);
      const part = (V, I, n, col, rad) => {
        gl.uniform3fv(y.U("uCol"), lin(col)); gl.uniform1f(y.U("uR"), rad);
        attrs(y, V, STRIDE * 4, [["aP", 3, 0], ["aN", 3, 12], ["aT", 3, 24], ["aQ", 4, 36]]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, I); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0);
      };
      if (!fuzz) {
        shadowOn(y, sh, 7);
        if (yarn.bn) part(yarn.bV, yarn.bI, yarn.bn, v.edgeColour || "#333333", yarn.br);
        if (yarn.n) part(yarn.V, yarn.I, yarn.n, v.fringeColour || "#e8e0d0", yarn.r);
      } else {
        gl.uniform3fv(y.U("uCol"), lin(v.fringeColour || "#e8e0d0")); gl.uniform1f(y.U("uR"), yarn.r);
        attrs(y, yarn.F, 32, [["aP", 3, 0], ["aN", 3, 12], ["aQ", 2, 24]]);
        gl.depthMask(false); gl.drawArrays(gl.LINES, 0, yarn.nf); gl.depthMask(true);
      }
    };
    yarnPass(P.yarn, false);
    if (yarn.nf) yarnPass(P.fuzz, true);
  }
  function draw(w, h, fb, sh) {
    rugs.forEach((r, i) => { if (near(i)) yarnOf(r); });
    room = buildRoom();
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    drawShadow(sh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h);
    gl.clearColor(0.3, 0.28, 0.25, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const c = camera(w, h), p = P.room, fl = floorOf(look.floorKind), ft = floorTex(fl[0]), fs = Math.min(3, Math.max(0.25, look.floorScale || 1));
    use(p);
    gl.uniformMatrix4fv(p.U("uProj"), false, c.proj); gl.uniformMatrix4fv(p.U("uView"), false, c.vw); gl.uniform3fv(p.U("uL"), L0); gl.uniform3fv(p.U("uCam"), c.eye);
    bind(0, ft.c); bind(1, ft.r); gl.uniform1i(p.U("tFC"), 0); gl.uniform1i(p.U("tFR"), 1); shadowOn(p, sh, 7);
    gl.uniform1f(p.U("uReady"), ft.ready ? 1 : 0); gl.uniform3fv(p.U("uAvg"), [1, 3, 5].map((o) => parseInt(fl[4].slice(o, o + 2), 16) / 255));
    gl.uniform1f(p.U("uSize"), fl[2] * fs); gl.uniform1f(p.U("uJoint"), fl[5] * fs); gl.uniform1f(p.U("uPolish"), fl[6]);
    gl.uniform1f(p.U("uFloorY"), FLOOR_AT); gl.uniform1f(p.U("uWallZ"), WALL_AT);
    attrs(p, roomBuf, 28, [["aP", 3, 0], ["aN", 3, 12], ["aK", 1, 24]]);
    gl.drawArrays(gl.TRIANGLES, 0, room.all);
    // Front to back, so the pile's layers of a rug that is covered cost nothing.
    rugs.map((r, i) => i).sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur)).forEach((i) => drawRug(rugs[i], i, c, sh));
  }
  function render() {
    shadow = shadow || target(Math.min(2048, maxN), Math.min(2048, maxN));
    draw(canvas.width, canvas.height, null, shadow);
  }
  // At rest: twice the size, averaged down, with a finer shadow. Moving stays quick.
  function renderFine() {
    const w = canvas.width * 2, h = canvas.height * 2;
    if (!depthTex || !w || !h || Math.max(w, h) > maxN) return;
    if (!fine || fine.w !== w || fine.h !== h) { freeTarget(fine); fine = target(w, h, true); }
    if (!fine.ok) return;
    shadowFine = shadowFine || target(Math.min(4096, maxN), Math.min(4096, maxN));
    draw(w, h, fine.fb, shadowFine);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    use(P.blit); bind(0, fine.tex); gl.uniform1i(P.blit.U("tF"), 0);
    quadBuf = quadBuf || buf(new Float32Array([-1, -1, 3, -1, -1, 3]));
    attrs(P.blit, quadBuf, 8, [["aP", 2, 0]]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  }

  // ---- Movement ----
  let frame = 0, last = 0, fineT = 0, running = false;
  function step(dt) {
    let busy = false;
    const to = (o, k, g, rate, eps) => { const d = g - o[k]; if (Math.abs(d) < eps) o[k] = g; else { o[k] += d * (1 - Math.exp(-dt * rate)); busy = true; } };
    const box = { glide, tx, open };
    to(box, "glide", cur, 4.2, 1e-3); if (rugs[cur]) to(box, "tx", centreOf(rugs[cur]), 4.2, 1e-3);
    if (box.open !== openTo) { const d = Math.sign(openTo - box.open) * dt / 1.1; box.open = Math.abs(openTo - box.open) <= Math.abs(d) ? openTo : box.open + d; busy = true; }
    ({ glide, tx, open } = box);
    for (const k of ["yaw", "pitch", "dist", "x", "y"]) to(cam, k, goal[k], 9, 1e-3);
    for (const r of rugs) {
      const was = r.angle;
      if (r.wait > 0) { r.wait -= dt; busy = true; } else if (r.t < 1) {
        r.t = Math.min(1, r.t + dt / 1.15); r.angle = r.from + (r.to - r.from) * ease(r.t); busy = true;
      }
      // The hem trails the arm and swings on a little when it stops.
      const push = Math.max(-0.05, Math.min(0.05, (r.angle - was) / Math.max(dt, 1e-3) * 0.016));
      r.vel += (-30 * (r.sway - push) - 3.6 * r.vel) * dt; r.sway += r.vel * dt;
      if (Math.abs(r.sway) > 4e-4 || Math.abs(r.vel) > 2e-3) busy = true; else r.sway = r.vel = 0;
    }
    return busy;
  }
  function tick(now) {
    frame = 0;
    if (!running) return;
    let dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000 || 0.016)) /* a frame may be stamped before the wake */, busy = false;
    last = now;
    for (const n = Math.ceil(dt / 0.017), d = dt / n; dt > 1e-6; dt -= d) busy = step(d) || busy;
    render();
    if (busy) frame = requestAnimationFrame(tick); else fineT = setTimeout(() => {
      renderFine();
      // Tie the next rug's fringe now, so turning to it does not stall.
      fineT = setTimeout(() => { const r = rugs[cur + 2]; if (r && !r.yarn) yarnOf(r); }, 200);
    }, 120);
  }
  function wake() { clearTimeout(fineT); if (running && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }
  function go(i, quick = false) {
    if (!rugs.length) { cur = 0; return; }
    const was = cur;
    cur = Math.min(rugs.length - 1, Math.max(0, i));
    if (cur !== was) { openTo = 0; open = 0; goal.x = goal.y = 0; if (goal.dist < HOME - 0.5) goal.dist = HOME; }
    let k = 0;
    const order = rugs.map((_, j) => j); if (cur < was) order.reverse();
    for (const j of order) {
      const r = rugs[j], to = j < cur ? TURNED + 0.02 * (cur - j - 1) : 0;
      if (Math.abs(r.to - to) < 1e-6 && !quick) continue;
      const flips = (r.to < -1) !== (to < -1);
      r.from = r.angle; r.to = to; r.t = quick ? 1 : 0; r.wait = quick || !flips ? 0 : 0.13 * k++;
      if (quick) r.angle = to;
    }
    if (quick) { glide = cur; if (rugs[cur]) tx = centreOf(rugs[cur]); }
    onFront?.(cur);
    wake();
  }

  // ---- The pointer: drag to look round, wheel for the next rug, Ctrl+wheel or double-click to go close ----
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  function zoom(f, e) {
    const b = canvas.getBoundingClientRect(), d0 = goal.dist, d1 = clamp(d0 * f, 1.1, 7), k = Math.tan(0.31) * (d0 - d1);
    const nx = ((e.clientX - b.left) / b.width) * 2 - 1, ny = 1 - ((e.clientY - b.top) / b.height) * 2;
    goal.dist = d1;
    if (d1 >= HOME - 0.2) { goal.x = goal.y = 0; } else { goal.x = clamp(goal.x + nx * k * (b.width / b.height), -1.7, 1.7); goal.y = clamp(goal.y + ny * k, -1.6, 1.4); }
    wake();
  }
  let drag = null, wheel = 0, wheelT = 0;
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, pan: e.button !== 0, far: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.abs(dx) + Math.abs(dy);
    if (drag.pan) { const k = (2 * Math.tan(0.31) * goal.dist) / canvas.clientHeight; goal.x = clamp(goal.x - dx * k, -1.7, 1.7); goal.y = clamp(goal.y + dy * k, -1.6, 1.4); }
    else { goal.yaw = clamp(goal.yaw - dx * 0.004, -0.75, 0.75); goal.pitch = clamp(goal.pitch + dy * 0.003, -0.12, 0.4); }
    wake();
  });
  const drop = () => { drag = null; };
  canvas.addEventListener("pointerup", (e) => {
    const d = drag; drop();
    if (!d || d.far > 5 || d.pan) return;
    // A plain click by either side turns that way, as you would reach for the rug's edge.
    const b = canvas.getBoundingClientRect(), x = (e.clientX - b.left) / b.width;
    if (x > 0.68) go(cur + 1); else if (x < 0.32) go(cur - 1);
  });
  canvas.addEventListener("pointercancel", drop);
  canvas.addEventListener("dblclick", (e) => {
    const b = canvas.getBoundingClientRect(), x = (e.clientX - b.left) / b.width;
    if (x > 0.68 || x < 0.32) return;
    if (goal.dist < HOME - 0.5) { goal.dist = HOME; goal.x = goal.y = 0; wake(); } else zoom(0.36, e);
  });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) { zoom(Math.exp(e.deltaY * 0.0022), e); return; }
    const now = performance.now();
    if (now - wheelT > 260) wheel = 0;
    wheelT = now; wheel += e.deltaY * (e.deltaMode ? 33 : 1);
    if (Math.abs(wheel) >= 60) { const s = Math.sign(wheel); wheel = -s * 200; go(cur + s); } // one notch, one rug
  }, { passive: false });

  return {
    gl, look, goal, cam,
    get front() { return cur; }, get open() { return openTo > 0; }, get moving() { return !!frame; },
    set(list, front = 0) { const keep = new Set(list.map((x) => x.rug).filter(Boolean)); rugs.filter((r) => !keep.has(r)).forEach(freeRug); rugs = list.map((x) => x.rug || (x.rug = makeRug(x))); go(front, true); },
    go, next: () => go(cur + 1), prev: () => go(cur - 1),
    full(on) { openTo = on ? 1 : 0; if (goal.dist > HOME - 0.2) goal.dist = on ? 6 : HOME; wake(); },
    zoomBy(f) { const b = canvas.getBoundingClientRect(); zoom(f, { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }); },
    size(w, h) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } wake(); },
    run(on) { running = on; if (on) wake(); else { cancelAnimationFrame(frame); frame = 0; clearTimeout(fineT); } },
    // The view at rest, at its sharpest, as a PNG.
    picture() { clearTimeout(fineT); render(); renderFine(); return new Promise((r) => canvas.toBlob(r, "image/png")); },
    settle(n = 900) { for (let i = 0; i < n && step(0.016); i++); },
  };
}
