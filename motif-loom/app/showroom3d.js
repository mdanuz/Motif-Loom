// The showroom: rugs hanging on a rack of swinging arms, as a carpet shop shows them. The front rug
// faces you; turning to the next swings it aside like a page. The rugs are the 3D view's own model,
// pile, bound edge and knotted fringe (viewer3d.js, fringe3d.js), hung by bending the flat rug over
// the arm in the vertex shader, so everything on it goes along.

import { VS, FS, buildMesh, mat, rugYarn } from "./viewer3d.js";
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
uniform vec4 uHang; uniform vec4 uMove; uniform float uArm; uniform float uEnd; uniform vec2 uGap;
// A swinging hem may not pass into the rugs either side of it: behind it (-z) the rugs still to
// come, in front (+z) those turned aside. uGap: how fast the room opens out from the hinge either way.
float room(float g, float L) { float k = 0.5 * L; return g <= k ? g : k + (L - k) * (1.0 - exp(-(g - k) / (L - k))); }
float swayAt(float X, float Y) {
  float d = max(-Y, 0.0);
  float rip = sin(X * 3.4 + uMove.w) + 0.5 * sin(X * 6.9 + 1.3 + uMove.w * 1.7);
  float g = uMove.x * d * d * (0.35 + 0.65 * (X + uArm)) + uMove.y * X * d + uMove.z * rip * smoothstep(0.05, 1.9, d);
  float r = max(X + uArm, 0.0);
  return room(-room(-g, 0.05 + r * uGap.x), 0.05 + r * uGap.y);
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
// A rug turned aside rolls itself up, pile in, across: from its far side to the hinge, into an
// upright tube. uRoll: x, 1 if it rolls; y, how much of its width is wound; z, half its width;
// w, one layer's thickness. The roll is a spiral, tight at the core: a layer further round for each thickness.
uniform vec4 uRoll;
const float CORE = 0.02;
float coil(float e) { return sqrt(CORE * CORE + max(e, 0.0) * uRoll.w / 3.14159265); }
float turnOf(float e) { return 2.0 * 3.14159265 / uRoll.w * (coil(e) - CORE); }
// Wound tight, the layers a rug hangs in (over the arm, folded under) press flat against each other.
float pressed(float o) { float k = 0.6 * uRoll.w; return k * (1.0 - exp(-o / k)); }
// The rug as hung, wound round an upright axis.
void rollAcross(inout vec3 q, inout vec3 n, inout vec3 t, inout vec3 b) {
  if (uRoll.x != 1.0 || uRoll.y <= 0.0) return;
  float W = uRoll.y, e = uRoll.z - q.x;
  if (e >= W) return;
  float ec = max(e, 0.0), phi = turnOf(W) - turnOf(ec), cs = cos(phi), sn = sin(phi);
  float dz = q.z - uHang.z;
  vec2 C = vec2(uRoll.z - W, uHang.z + coil(W)), o = vec2(0.0, (dz < 0.0 ? -pressed(-dz) : dz) - coil(ec));
  q.xz = C + vec2(o.x * cs - o.y * sn, o.x * sn + o.y * cs);
  n.xz = vec2(n.x * cs - n.z * sn, n.x * sn + n.z * cs);
  t.xz = vec2(t.x * cs - t.z * sn, t.x * sn + t.z * cs);
  b.xz = vec2(b.x * cs - b.z * sn, b.x * sn + b.z * cs);
}
vec3 hangDir(vec3 v, vec2 n) { vec2 al = vec2(-n.y, n.x); return vec3(v.z, -v.x * al + v.y * n); }
// uTurn: a round rug is turned a quarter first, so its design stands upright as drawn (a rectangle
// hangs by its length, so its picture lies on its side).
uniform float uTurn;
void bend(inout vec3 p, inout vec3 n, inout vec3 t, inout vec3 b) {
  if (uTurn > 0.5) { p.xz = vec2(-p.z, p.x); n.xz = vec2(-n.z, n.x); t.xz = vec2(-t.z, t.x); b.xz = vec2(-b.z, b.x); }
  vec2 c, m; hangAt(uHang.x - p.x, c, m);
  vec3 q = vec3(p.z, c + m * p.y);
  n = hangDir(n, m); t = hangDir(t, m); b = hangDir(b, m);
  rollAcross(q, n, t, b);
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
// Rugs turned aside sink a little into the backdrop, so the one in front holds the eye.
const DIM_U = "uniform float uDim; uniform vec3 uDimTo;\n";
const dimmed = (fs, out, col) => swap(fs, ["void main", DIM_U + "void main"], [out + col, out + `mix(${col}, uDimTo, uDim)`]);

const VS_ROOM = `
attribute vec3 aP; attribute vec3 aN; attribute float aK; uniform mat4 uProj; uniform mat4 uView;
varying vec3 vP; varying vec3 vN; varying float vK;
void main() { vP = aP; vN = aN; vK = aK; gl_Position = uProj * uView * vec4(aP, 1.0); }`;
// aK: 0 floor, 1 backdrop, 3 steel.
// No room: a seamless backdrop, floor and back the same soft gradient (fixed to the screen, so no
// corner shows), with only the rugs' shadows on it to stand them in space.
const BACK_GLSL = `
uniform vec2 uRes; uniform vec3 uTop; uniform vec3 uBot; uniform vec3 uGlow;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 backAt(vec2 f) {
  vec2 s = f / uRes, c = (s - vec2(0.5, 0.58)) * vec2(uRes.x / uRes.y, 1.0);
  return mix(uBot, uTop, smoothstep(0.0, 1.0, s.y)) + uGlow * (1.0 - smoothstep(0.0, 0.85, length(c))) + (h1(f) - 0.5) / 255.0; // dithered: no banding
}`;
// The backdrop itself, behind everything.
const FS_BACK = `precision highp float;${BACK_GLSL}
void main() { gl_FragColor = vec4(backAt(gl_FragCoord.xy), 1.0); }`;
const FS_ROOM = `
precision highp float;
uniform vec3 uL; uniform vec3 uCam;${BACK_GLSL}
uniform float uFloorY; uniform float uWallZ;
varying vec3 vP; varying vec3 vN; varying float vK;
${SHADOW_GLSL}${ROOM_GLSL}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 N = normalize(vN), V = normalize(uCam - vP), L = normalize(uL);
  float sun = vK > 0.5 && vK < 2.5 ? 1.0 : lightSoft(vP + N * (vK > 2.5 ? 0.02 : 0.01), vK > 2.5 ? 0.004 : 0.006);
  if (vK < 2.5) {
    vec3 bg = backAt(gl_FragCoord.xy);
    // Shadows fade out with distance from the rack, so the floor's far edge never shows.
    float near = 1.0 - smoothstep(1.2, 4.5, length(vP.xz - vec2(0.0, -0.6)));
    float shade = mix(1.0, 0.7, (1.0 - sun) * near);
    gl_FragColor = vec4(bg * shade, 1.0);
    return;
  }
  // Steel: dark and glossy, catching the light.
  vec3 alb = vec3(0.05), H = normalize(L + V), up = vec3(0.0, 1.0, 0.0), key = KEY * sun;
  vec3 col = alb * (max(dot(N, L), 0.0) * key + roomFill(N, up, L));
  col += key * 0.8 * pow(max(dot(N, H), 0.0), 120.0);
  vec3 R = reflect(-V, N); col += pow(mix(uBot, uTop, smoothstep(-0.3, 0.7, R.y)), vec3(2.2)) * 0.07;
  gl_FragColor = vec4(pow(aces(col), vec3(1.0 / 2.2)), 1.0);
}`;

// The stock: warehouse racking behind the rack, its shelves full of rugs rolled and folded, far back
// and soft, sinking into the backdrop with distance, so the room reads full without taking the eye.
// aC: a tint, or (-1, ..) for the soft shadow at a rack's foot.
const VS_STOCK = `
attribute vec3 aP; attribute vec3 aN; attribute vec2 aUV; attribute vec3 aC; uniform mat4 uProj; uniform mat4 uView;
varying vec3 vP; varying vec3 vN; varying vec2 vUV; varying vec3 vC;
void main() { vP = aP; vN = aN; vUV = aUV; vC = aC; gl_Position = uProj * uView * vec4(aP, 1.0); }`;
const FS_STOCK = `
precision highp float;
uniform sampler2D tAlb; uniform vec3 uL; uniform vec3 uCam; uniform float uFog; uniform float uLit;${BACK_GLSL}
varying vec3 vP; varying vec3 vN; varying vec2 vUV; varying vec3 vC;
void main() {
  vec3 bg = backAt(gl_FragCoord.xy);
  float far = uFog * (1.0 - exp(-max(length(vP - uCam) - 2.0, 0.0) * 0.12));
  if (vC.r < 0.0) { // under a rack: darker where it stands, fading out to either side
    float k = 1.0 - smoothstep(0.0, 1.0, abs(vUV.y * 2.0 - 1.0));
    gl_FragColor = vec4(bg * (1.0 - 0.2 * k * (1.0 - far)), 1.0); return;
  }
  vec3 N = normalize(vN), alb = pow(texture2D(tAlb, vUV, 1.5).rgb, vec3(2.2)) * vC; // a little out of focus
  vec3 col = alb * (0.78 * max(dot(N, normalize(uL)), 0.0) + 0.34 + 0.12 * N.y) * uLit;
  col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))), 0.3); // quieter colours than the rugs in front
  gl_FragColor = vec4(mix(pow(col / (1.0 + 0.2 * col), vec3(1.0 / 2.2)), bg, far), 1.0);
}`;

const ARM_R = 0.034, FOLD_R = 0.05, STEP = [0.075, -0.115], ARM_Y = 1.12, FLOOR_AT = -1.78, WALL_AT = -1.75, TURNED = -2.85;
// The rail is a V: rugs still to see on the right branch, those turned aside on the left, the newest
// turned nearest you, as the pages of a book lie. A rug's hinge slides over as it swings.
const LEFT = [Math.sin(TURNED), Math.cos(TURNED)];
// The thickness of one turn of a rolled rug, and how far apart the turned rugs hang: rolled, they need room.
const LAYER = 0.02, SPREAD = (rolled) => (rolled ? 0.27 : 0.115);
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
    rug: program(hung(VS, "bend(p, n, t, b);"), swap(dimmed(FS, "gl_FragColor = vec4(", "outc"), ["const float PI", SHADOW_GLSL + "\nconst float PI"], UP, CLEAR, NEW,
      ["float sun = 1.0, nap", "float sun = lightAt(vP + Ng * 0.014, 5.0, 0.0012), nap"],
      // The back of a rug: the knots show through, flat and a little dull.
      ["  vec3 alb = pow(base.rgb, vec3(2.2));\n", "  vec3 alb = pow(base.rgb, vec3(2.2));\n  if (uBack > 0.5) { vec2 k = vRaw * uTuft * 0.5; alb = mix(vec3(dot(alb, vec3(0.3, 0.5, 0.2))), alb, 0.72) * (0.62 + 0.2 * h1(floor(k))); }\n"],
      ["uniform float uRelief;", "uniform float uBack; uniform float uRelief;"])),
    yarn: program(swap(hung(VS_YARN, "vec3 b0 = t; bend(p, n, t, b0);"), ["vM = aP;", "vM = w.xyz;"]), swap(dimmed(FS_YARN, "gl_FragColor = vec4(", "pow(aces(col), vec3(1.0 / 2.2))"), UP, CLEAR, inWorld)),
    fuzz: program(hung(VS_FUZZ, "vec3 t0 = n, b0 = n; bend(p, n, t0, b0);"), dimmed(FS_FUZZ, "gl_FragColor = vec4(", "pow(uCol, vec3(1.0 / 2.2)) * (0.55 + 0.45 * vLit)")),
    depth: program(swap(hung(VS_DEPTH, "vec3 n0 = vec3(0.0, 1.0, 0.0), t0 = n0, b0 = n0; bend(p, n0, t0, b0); p = (uModel * vec4(p, 1.0)).xyz;"), ["uniform mat4 uS;", "uniform mat4 uS; uniform mat4 uModel;"]), FS_DEPTH),
    depthRoom: program(VS_DEPTH, FS_DEPTH),
    room: program(VS_ROOM, FS_ROOM),
    stock: program(VS_STOCK, FS_STOCK),
    back: program("attribute vec2 aP; void main() { gl_Position = vec4(aP, 0.9999, 1.0); }", FS_BACK),
    // Depth of field: the room behind, drawn small, blurred one way then the other.
    blur: program("attribute vec2 aP; varying vec2 vU; void main() { vU = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }",
      `precision highp float; uniform sampler2D tF; uniform vec2 uStep; varying vec2 vU;
      void main() {
        vec3 c = texture2D(tF, vU).rgb * 0.2270;
        c += (texture2D(tF, vU + uStep * 1.3846).rgb + texture2D(tF, vU - uStep * 1.3846).rgb) * 0.3162;
        c += (texture2D(tF, vU + uStep * 3.2308).rgb + texture2D(tF, vU - uStep * 3.2308).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0);
      }`),
    // The blurred room laid under the rack, a little darker toward the edges so the eye goes to the middle.
    back2: program("attribute vec2 aP; varying vec2 vU; void main() { vU = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }",
      `precision highp float; uniform sampler2D tF; uniform float uVig; uniform vec2 uAsp; varying vec2 vU;
      void main() {
        vec2 d = (vU - vec2(0.5, 0.52)) * uAsp;
        gl_FragColor = vec4(texture2D(tF, vU).rgb * (1.0 - uVig * smoothstep(0.25, 0.95, length(d))), 1.0);
      }`),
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
    if (data instanceof HTMLImageElement || data instanceof HTMLCanvasElement) gl.texImage2D(gl.TEXTURE_2D, 0, format, format, type, data);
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
  const cam = { yaw: 0.1, pitch: 0.03, dist: 4.9, x: 0, y: 0 }, goal = { ...cam };
  // The backdrop: top and bottom of its gradient and the glow behind the rack, in sRGB 0..1.
  // pipes: the rail and arms drawn, or the rugs left to float.
  // roll: a rug turned aside rolls up into an upright tube; else it hangs flat.
  // stock: warehouse racking full of rugs in the back.
  const look = { dark: false, pipes: false, roll: true, stock: true };
  // How far a rug is rolled: it rolls as it swings aside, unrolls as it swings back.
  const rolled = (r) => { if (!look.roll) return 0; const k = Math.min(1, Math.max(0, r.angle / TURNED)), t = Math.min(1, Math.max(0, (k - 0.15) / 0.75)); return t * t * (3 - 2 * t); };
  const BACK = { light: [[0.955, 0.952, 0.945], [0.845, 0.838, 0.828], [0.035, 0.035, 0.035]], dark: [[0.17, 0.175, 0.19], [0.075, 0.078, 0.088], [0.05, 0.052, 0.06]] };
  // open: how far the rugs are let down to full length. A round rug always hangs whole: folded, a
  // circle reads as broken. seen: the same for the front rug, as the eye follows it.
  let glide = 0, tx = 0, open = 0, openTo = 0, seen = 0;
  const openOf = (r) => (r?.round ? 1 : open);
  try { open = openTo = localStorage.getItem("motifloom.showroom.full") === "1" ? 1 : 0; } catch {}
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
    const rug = { v, mesh: meshOf(v), half: B, body, reach: A, round: !rect, tex: ["alb", "nrm", "dir", "orm"].map((k) => texture(maps.n, maps.n, maps[k], true)),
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
  const slot = (k) => (k >= 0 ? [k * STEP[0], k * STEP[1]] : [-k * LEFT[0] * SPREAD(look.roll), -k * LEFT[1] * SPREAD(look.roll)]);
  const hinge = (i) => { const s = slot(i - glide); return [-armLen() / 2 + s[0], ARM_Y, s[1]]; };
  // How far the rail has moved on: each rug counts as far as it has swung, so the hinges keep pace with it.
  const turned = () => rugs.reduce((n, r) => n + Math.min(1, Math.max(0, r.angle / TURNED)), 0);
  const outOf = (r) => armLen() - r.half - 0.04;
  function place(r, i) {
    const h = hinge(i);
    return mat.mul(mat.mul(mat.trans(...h), mat.rotY(r.angle)), mat.trans(outOf(r), 0, 0));
  }
  const centreOf = (r) => -armLen() / 2 + outOf(r);
  // How much of the front rug shows, top to bottom (o: how far it is let down), and how far back the
  // eye stands so it fills the view, with a little of its neighbours either side.
  const visOf = (r, o) => 1.5 * r.body + o * (0.5 * r.body + 0.25) + 0.14;
  function fit(full) {
    const r = rugs[cur];
    if (!r) return 4.9;
    const asp = canvas.clientWidth / Math.max(1, canvas.clientHeight) || 1.6, t = Math.tan(0.31);
    return Math.max(2.2, visOf(r, full || r.round ? 1 : 0) / 2 / t / 0.8, (2 * r.half + 0.7) / 2 / (t * asp) / 0.82);
  }
  let home = 4.9;
  // A new front rug, or a new window size: step to where it fits, unless you went close.
  function refit(force) {
    const close = goal.dist < home - 0.5;
    home = fit(false);
    if (force || !close) goal.dist = openTo ? fit(true) : home;
  }

  // ---- Steel, walls and floor (world space; rebuilt as the arms move) ----
  const roomBuf = gl.createBuffer(), still = [];
  const quad = (out, a, b, c, d, n, k) => { for (const p of [a, b, c, a, c, d]) out.push(...p, ...n, k); };
  {
    // A floor to catch the shadows, the backdrop's own colour: its shadows fade long before its end.
    const x = 40, z0 = -24, z1 = 9, y0 = FLOOR_AT;
    quad(still, [-x, y0, z1], [x, y0, z1], [x, y0, z0], [-x, y0, z0], [0, 1, 0], 0);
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
    const a = hinge(-1.2), b = hinge(Math.max(n, 2) + 0.2), c = [-len / 2, ARM_Y, 0], y = ARM_Y + 0.1;
    if (n && look.pipes) {
      tube(out, [a[0], y, a[2]], [c[0], y, c[2]], 0.026); tube(out, [c[0], y, c[2]], [b[0], y, b[2]], 0.026);
      rugs.forEach((r, i) => {
        const h = hinge(i), c = Math.cos(r.angle), s = Math.sin(r.angle);
        tube(out, [h[0], ARM_Y - 0.03, h[2]], [h[0], y, h[2]], 0.016, 10);
        tube(out, h, [h[0] + c * len, ARM_Y, h[2] - s * len], ARM_R - 0.012);
      });
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, roomBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.DYNAMIC_DRAW);
    return { still: still.length / 7, all: out.length / 7 };
  }

  // ---- The stock in the back ----
  // Pallet racking in two rows, the far one fainter: steel uprights, orange beams, five shelves. On
  // them, piles of rolled rugs and stacks of folded ones, in the designs on the rack and in plain
  // natural dyes. The same every time (seeded), re-dressed when the rugs on the rack change.
  const DYES = ["#8c2d2a", "#2f3d6b", "#c9a64a", "#5a6b3a", "#e8dcc4", "#6b4a35", "#9a5a3c", "#3c5a6b", "#b98a7a"].map(lin);
  const white = texture(1, 1, new Uint8Array([255, 255, 255, 255]), false);
  let stock = null;
  function buildStock() {
    let seed = 7;
    const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    // One group per rug's picture, then plain, then one per sign.
    const n = rugs.length, groups = Array.from({ length: n + 1 }, () => []), texOf = rugs.map((r) => r.tex[0]).concat(white);
    // Each row of racking is built along x with its face at z = 0, then turned to run away from the
    // eye: T = { X, s } puts its face at x = X, facing s (toward the aisle in the middle). Detail drops
    // with distance (lod).
    let T = null, lod = 1;
    const push = (g, P, N, uv, c) => {
      if (T) { P = [T.X + T.s * P[2], P[1], T.Z - P[0]]; N = [T.s * N[2], N[1], -N[0]]; }
      groups[g].push(...P, ...N, ...uv, ...c);
    };
    const sign = (text) => { texOf.push(signTex(text)); groups.push([]); return groups.length - 1; };
    const quad = (g, a, b, c, d, N, uvs, col) => { for (const k of [0, 1, 2, 0, 2, 3]) push(g, [a, b, c, d][k], N, uvs[k], col); };
    // A box, its faces mapped by uvOf(face) to four corners.
    const box = (g, x0, y0, z0, x1, y1, z1, col, uvOf = () => [[0, 0], [1, 0], [1, 1], [0, 1]]) => {
      const F = [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
        [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]],
        [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]]];
      F.forEach((f, k) => quad(g, f[0], f[1], f[2], f[3], f[4], uvOf(k), col));
    };
    // A rolled rug lying along x: its pattern round it, its ends the backing's colour.
    const roll = (g, x0, x1, y, z, r, col, u0, v0) => {
      const S = lod > 0.5 ? 14 : 8, ring = (k) => (k / S) * Math.PI * 2;
      for (let k = 0; k < S; k++) {
        const a = ring(k), b = ring(k + 1), na = [0, Math.cos(a), Math.sin(a)], nb = [0, Math.cos(b), Math.sin(b)];
        const pa = (x) => [x, y + r * na[1], z + r * na[2]], pb = (x) => [x, y + r * nb[1], z + r * nb[2]];
        const va = v0 + (k / S) * 0.45, vb = v0 + ((k + 1) / S) * 0.45;
        for (const [P, N, uv] of [[pa(x0), na, [u0, va]], [pa(x1), na, [u0 + 1, va]], [pb(x1), nb, [u0 + 1, vb]], [pa(x0), na, [u0, va]], [pb(x1), nb, [u0 + 1, vb]], [pb(x0), nb, [u0, vb]]]) push(g, P, N, uv, col);
        for (const [x, s] of [[x0, -1], [x1, 1]]) for (const P of s > 0 ? [[x, y, z], pa(x), pb(x)] : [[x, y, z], pb(x), pa(x)]) push(g, P, [s, 0, 0], [u0 + 0.02, v0], col.map((c) => c * 0.8));
      }
    };
    // A rug for the shelf: one of those on the rack of the right shape, or now and then a plain dyed one.
    const RECT = rugs.map((r, k) => k).filter((k) => !rugs[k].round), ROUND = rugs.map((r, k) => k).filter((k) => rugs[k].round);
    const pick = (from = RECT) => { const plain = !from.length || rnd() < 0.3; const j = 0.88 + rnd() * 0.22; return plain ? [n, DYES[Math.floor(rnd() * DYES.length)].map((c) => c * j)] : [from[Math.floor(rnd() * from.length)], [j, j * (0.96 + rnd() * 0.06), j * (0.94 + rnd() * 0.08)]]; };
    // A round rug as a disc: centre C, its face spanned by U and V (unit), facing N, radius R, thick t.
    // Its picture fills the face as drawn; the rim and back are its edge's colour.
    const disc = (g, C, U, V, N, R, t, col, size) => {
      const S = lod > 0.5 ? 24 : 12, at = (a, rr, side) => [0, 1, 2].map((i) => C[i] + (U[i] * Math.cos(a) + V[i] * Math.sin(a)) * rr + N[i] * side * t / 2);
      const uv = (a, rr) => [0.5 + Math.cos(a) * rr * size / 2, 0.5 - Math.sin(a) * rr * size / 2], rim = uv(0.3, 0.98), back = col.map((c) => c * 0.75);
      for (let k = 0; k < S; k++) {
        const a = (k / S) * Math.PI * 2, b = ((k + 1) / S) * Math.PI * 2;
        for (const [P, q] of [[at(0, 0, 1), uv(0, 0)], [at(a, R, 1), uv(a, 1)], [at(b, R, 1), uv(b, 1)]]) push(g, P, N, q, col);
        for (const P of [at(0, 0, -1), at(b, R, -1), at(a, R, -1)]) push(g, P, N.map((x) => -x), rim, back);
        const na = [0, 1, 2].map((i) => U[i] * Math.cos(a) + V[i] * Math.sin(a)), nb = [0, 1, 2].map((i) => U[i] * Math.cos(b) + V[i] * Math.sin(b));
        // The rim shows the border running round it.
        const ra = uv(a, 0.96), rb = uv(b, 0.96);
        for (const [P, nn, q] of [[at(a, R, 1), na, ra], [at(a, R, -1), na, ra], [at(b, R, -1), nb, rb], [at(a, R, 1), na, ra], [at(b, R, -1), nb, rb], [at(b, R, 1), nb, rb]]) push(g, P, nn, q, col);
      }
    };
    // For a round shelf: a round rug's picture whole, or the middle of a rectangle's (its medallion reads
    // as a round rug), or a plain dyed one.
    const pickRound = () => {
      const k = rnd(), j = 0.88 + rnd() * 0.22, tint = [j, j * (0.96 + rnd() * 0.06), j * (0.94 + rnd() * 0.08)];
      if (ROUND.length && k < 0.6) { const g = ROUND[Math.floor(rnd() * ROUND.length)]; return [g, tint, rugs[g].v.rugSize || 1]; }
      if (RECT.length && k < 0.9) return [RECT[Math.floor(rnd() * RECT.length)], tint, 0.5 + rnd() * 0.15];
      return [n, DYES[Math.floor(rnd() * DYES.length)].map((c) => c * j), 1];
    };
    // Round rugs on a shelf, as a warehouse keeps them: lying flat in piles of a size, the piles of
    // different sizes side by side, their rims showing the borders; now and then a few rolled.
    const rounds = (x0, x1, base, room, zf, zb, rolled) => {
      if (rolled) {
        const r = 0.12 + rnd() * 0.04;
        for (let k = 0; k < 3; k++) {
          const z = zf - 0.03 - r - k * 2 * r, [g, col] = pickRound(), cut = 0.4 + rnd() * 0.5;
          if (z - r > zb) roll(g, x0 + 0.1 + cut / 2, x1 - 0.1 - cut / 2, base + r, z, r, col, rnd(), rnd());
        }
        return;
      }
      let x = x0 + 0.05;
      while (true) {
        const R = Math.min((zf - zb) / 2 - 0.04, 0.3 + rnd() * 0.28);
        if (x + 2 * R > x1) break;
        let y = base; const count = 4 + Math.floor(rnd() * 9), cz = (zf + zb) / 2 + (rnd() - 0.5) * 0.08, [g0] = pickRound();
        for (let k = 0; k < count && y + 0.05 < base + room; k++) {
          const t = 0.035 + rnd() * 0.02, [g, col, size] = rnd() < 0.35 ? [g0, ...pickRound().slice(1)] : pickRound(), rr = R * (0.94 + rnd() * 0.06);
          disc(g, [x + R + (rnd() - 0.5) * 0.05, y + t / 2, cz + (rnd() - 0.5) * 0.05], [1, 0, 0], [0, 0, -1], [0, 1, 0], rr, t, col, size);
          y += t;
        }
        x += 2 * R + 0.06 + rnd() * 0.12;
      }
    };
    const BW = 2.8, BAYS = 10, DEEP = 1.2, LEVELS = [FLOOR_AT, -0.35, 1.1, 2.55, 4.0], TOP = 4.6, Z0 = -6, GAP = 3.2;
    const STEEL = lin("#7d8590"), BEAM = lin("#c8642a");
    // Aisles: rows of racking running away from the eye on both sides, five a side, each 28 m long,
    // fading into the distance. The first two rows on the right hold the round rugs.
    const SIGN_ROUND = sign("ROUND RUGS"), SIGN_RECT = sign("RECTANGLE RUGS");
    const ARM = lin("#2f5d8a"), WOOD = lin("#7a5a3a");
    // Cantilever racking, as carpet warehouses keep long rolls: a spine of columns with arms reaching
    // out both ways, no posts in front, the rolls lying along it across several arms.
    const cantilever = (len, X) => {
      const mid = -DEEP / 2;
      for (let b = 0; b <= BAYS; b++) {
        const x = b * BW;
        box(n, x - 0.06, FLOOR_AT, mid - 0.04, x + 0.06, TOP, mid + 0.04, ARM);
        box(n, x - 0.07, FLOOR_AT, -DEEP + 0.04, x + 0.07, FLOOR_AT + 0.12, -0.04, ARM);
      }
      box(n, 0, FLOOR_AT + 1.2, mid - 0.025, len, FLOOR_AT + 1.26, mid + 0.025, ARM);
      for (let y = FLOOR_AT + 0.72; y < TOP - 0.3; y += 0.8) {
        for (let b = 0; b <= BAYS; b++) {
          const x = b * BW;
          box(n, x - 0.035, y - 0.07, -DEEP + 0.04, x + 0.035, y, -0.04, ARM);
          box(n, x - 0.035, y, -0.09, x + 0.035, y + 0.06, -0.04, ARM);
        }
        if (rnd() < 0.05) continue;
        let x = 0.1;
        while (true) {
          const L = 2.4 + rnd() * 3.2;
          if (x + L > len - 0.1) break;
          lod = Math.hypot(X, Z0 - x - L / 2) < 18 ? 1 : 0;
          // Two side by side on the arms, often a third in the groove on top.
          const r = 0.11 + rnd() * 0.02, z1 = -0.09 - r, z2 = z1 - 2 * r;
          for (const [z, yy, p] of [[z1, y + r, 0.97], [z2, y + r, 0.9], [z1 - r, y + r + r * Math.sqrt(3), 0.6]]) if (rnd() < p) {
            const [g, col] = pick(), j = rnd() * 0.3;
            roll(g, x + j, x + L - j * 0.5, yy, z, r, col, rnd(), rnd());
          }
          x += L + 0.12 + rnd() * 0.3;
        }
      }
    };
    // A pile on the floor at a row's end: a pyramid of rolls, a bazaar heap of flat rugs to turn over,
    // or, by the round rugs, a stack of them, each on its pallet.
    const pile = (cx, cz, kind) => {
      lod = 1;
      box(n, cx - 0.8, FLOOR_AT, cz - 0.56, cx + 0.8, FLOOR_AT + 0.12, cz + 0.56, WOOD);
      const y0 = FLOOR_AT + 0.12;
      if (kind === "rolls") {
        const r = 0.13;
        for (const [cnt, row] of [[4, 0], [3, 1], [2, 2], [rnd() < 0.6 ? 1 : 0, 3]]) for (let i = 0; i < cnt; i++) {
          const [g, col] = pick(), j = (rnd() - 0.5) * 0.15;
          roll(g, cx - 0.78 + j, cx + 0.78 + j, y0 + r + row * r * Math.sqrt(3), cz + (i - (cnt - 1) / 2) * 2.04 * r, r, col, rnd(), rnd());
        }
        return;
      }
      let y = y0; const count = 9 + Math.floor(rnd() * 8);
      for (let k = 0; k < count; k++) {
        const t = 0.03 + rnd() * 0.02, dx = (rnd() - 0.5) * 0.1, dz = (rnd() - 0.5) * 0.08;
        if (kind === "round") {
          const [g, col, size] = pickRound();
          disc(g, [cx + dx, y + t / 2, cz + dz], [1, 0, 0], [0, 0, -1], [0, 1, 0], 0.52 + rnd() * 0.04, t, col, size);
        } else {
          const [g, col] = pick(), v = rnd(), hw = 0.72 + rnd() * 0.08, hd = 0.47 + rnd() * 0.05;
          box(g, cx - hw + dx, y, cz - hd + dz, cx + hw + dx, y + t, cz + hd + dz, col, (f) => (f === 2 ? [[0, 1], [1, 1], [1, 0], [0, 0]] : [[0, v], [1, v], [1, v + 0.015], [0, v + 0.015]]));
        }
        y += t;
      }
    };
    // A swing-arm rack like the one in front, its rugs fanned out like pages: pole at (px, pz), the
    // first arm facing the eye, the rest turning away to one side (flip).
    const swing = (px, pz, flip) => {
      lod = 0;
      const yT = FLOOR_AT + 2.3, H = 1.7, a0 = 0.05, a1 = 0.95;
      box(n, px - 0.03, FLOOR_AT, pz - 0.03, px + 0.03, yT + 0.2, pz + 0.03, STEEL);
      box(n, px - 0.32, FLOOR_AT, pz - 0.32, px + 0.32, FLOOR_AT + 0.05, pz + 0.32, STEEL);
      for (let k = 0; k < 9; k++) {
        const th = k * 0.31 + rnd() * 0.06, d = [flip * Math.cos(th), 0, -Math.sin(th)], N = [flip * Math.sin(th), 0, Math.cos(th)], B = N.map((x) => -x);
        const y1 = yT - k * 0.02, y0 = y1 - H * (0.8 + rnd() * 0.2), P = (t, y) => [px + d[0] * t, y, pz + d[2] * t];
        const [l, r] = flip > 0 ? [a0, a1] : [a1, a0], [g, col] = pick(), back = col.map((c) => c * 0.7);
        quad(g, P(l, y0), P(r, y0), P(r, y1), P(l, y1), N, [[0, 1], [1, 1], [1, 0], [0, 0]], col);
        quad(g, P(r, y0), P(l, y0), P(l, y1), P(r, y1), B, [[1, 1], [0, 1], [0, 0], [1, 0]], back);
        quad(n, P(l, y1), P(r, y1), P(r, y1 + 0.04), P(l, y1 + 0.04), N, [[0, 0], [1, 0], [1, 1], [0, 1]], STEEL);
        quad(n, P(r, y1), P(l, y1), P(l, y1 + 0.04), P(r, y1 + 0.04), B, [[0, 0], [1, 0], [1, 1], [0, 1]], STEEL);
      }
    };
    // In the aisles beside the middle one, where they show past the rack.
    for (const [px, pz, flip] of [[-3.9, -10, 1], [3.9, -11, -1], [-3.9, -19, 1], [3.9, -21, -1], [-7.1, -14, 1], [7.1, -16, -1]]) swing(px, pz, flip);
    for (let k = 0; k < 5; k++) for (const s of [1, -1]) {
      const X = -s * (GAP / 2 + k * GAP), round = s < 0 && k < 2, zf = 0, zb = -DEEP, len = BAYS * BW;
      const cant = (s > 0 && (k === 0 || k === 3)) || (s < 0 && k === 3);
      // Its sign, hung across the row's end.
      T = null;
      const xa = X - s * (DEEP + 0.25), xb = X + s * 0.25, sy0 = 2.5, sy1 = 2.86, sz = Z0 + 0.4;
      quad(round ? SIGN_ROUND : SIGN_RECT, [Math.min(xa, xb), sy0, sz], [Math.max(xa, xb), sy0, sz], [Math.max(xa, xb), sy1, sz], [Math.min(xa, xb), sy1, sz], [0, 0, 1], [[0, 1], [1, 1], [1, 0], [0, 0]], [1, 1, 1]);
      for (const x of [xa, xb]) box(n, x - 0.008, sy1, sz - 0.008, x + 0.008, TOP, sz + 0.008, STEEL);
      pile(X - s * DEEP / 2, Z0 + 0.9, round ? "round" : (k + (s > 0 ? 0 : 1)) % 2 ? "flat" : "rolls");
      T = { X, s, Z: Z0 };
      // The soft shadow along the row's foot.
      quad(n, [-0.6, FLOOR_AT + 0.004, zf + 0.8], [len + 0.6, FLOOR_AT + 0.004, zf + 0.8], [len + 0.6, FLOOR_AT + 0.004, zb - 0.8], [-0.6, FLOOR_AT + 0.004, zb - 0.8], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [-1, 0, 0]);
      if (cant) { cantilever(len, X); continue; }
      for (let b = 0; b <= BAYS; b++) for (const z of [zf, zb]) { const x = b * BW; box(n, x - 0.045, FLOOR_AT, z - 0.045, x + 0.045, TOP, z + 0.045, STEEL); }
      for (let b = 0; b < BAYS; b++) {
        const x0 = b * BW + 0.06, x1 = x0 + BW - 0.12;
        lod = Math.hypot(X, Z0 - b * BW) < 18 ? 1 : 0;
        LEVELS.forEach((lv, li) => {
          if (li) for (const z of [zf, zb]) box(n, x0 - 0.02, lv - 0.12, z - 0.03, x1 + 0.02, lv, z + 0.03, BEAM);
          const base = li ? lv + 0.01 : FLOOR_AT, room = (LEVELS[li + 1] ?? TOP) - 0.14 - base, what = rnd();
          if (what < 0.08) return; // an empty shelf, just sold
          if (round) { rounds(x0, x1, base, room, zf, zb, what > 0.8); return; }
          if (what < 0.68) {
            // A pile of rolls: three along the bottom, two in the grooves above, sometimes one more.
            const r = 0.13 + rnd() * 0.05, rows = [[3, 0], [2, 1], [rnd() < 0.5 ? 1 : 0, 2]];
            for (const [cnt, row] of rows) for (let k = 0; k < cnt; k++) {
              const y = base + r + row * r * Math.sqrt(3), z = zf - 0.03 - r - (k + row * 0.5) * 2 * r;
              if (y + r > base + room || z - r < zb) continue;
              const shift = (rnd() - 0.5) * 0.25, cut = rnd() * 0.35, [g, col] = pick();
              roll(g, x0 + 0.08 + shift + cut * 0.5, x1 - 0.08 + shift - cut * 0.5, y, z, r * (0.9 + rnd() * 0.15), col, rnd(), rnd());
            }
          } else {
            // A stack of folded rugs, each a little askew, their edges showing the borders.
            let y = base; const count = 3 + Math.floor(rnd() * 7);
            for (let k = 0; k < count && y + 0.08 < base + room; k++) {
              const t = 0.06 + rnd() * 0.03, dx = (rnd() - 0.5) * 0.12, dz = (rnd() - 0.5) * 0.08, [g, col] = pick(), v = rnd();
              const w0 = x0 + 0.25 + dx, w1 = x1 - 0.25 + dx - rnd() * 0.3;
              box(g, w0, y, zb + 0.12 + dz, w1, y + t, zf - 0.1 + dz, col, (f) => (f === 2 ? [[0, v], [1, v], [1, v + 0.4], [0, v + 0.4]] : [[0, v], [1, v], [1, v + 0.015], [0, v + 0.015]]));
              y += t;
            }
          }
        });
      }
    }
    T = null;
    return groups.map((d, k) => ({ tex: texOf[k], own: k > n, buf: d.length ? buf(new Float32Array(d)) : null, count: d.length / 11 }));
  }
  function drawStock(c, backdrop) {
    if (!stock) stock = buildStock();
    const p = P.stock; use(p); backdrop(p);
    gl.uniformMatrix4fv(p.U("uProj"), false, c.proj); gl.uniformMatrix4fv(p.U("uView"), false, c.vw);
    gl.uniform3fv(p.U("uL"), L0); gl.uniform3fv(p.U("uCam"), c.eye); gl.uniform1f(p.U("uFog"), look.dark ? 0.8 : 0.85); gl.uniform1f(p.U("uLit"), look.dark ? 0.55 : 1); // the warehouse lights low in the dark gl.uniform1i(p.U("tAlb"), 0);
    for (const g of stock) {
      if (!g.buf) continue;
      bind(0, g.tex); attrs(p, g.buf, 44, [["aP", 3, 0], ["aN", 3, 12], ["aUV", 2, 24], ["aC", 3, 32]]);
      gl.drawArrays(gl.TRIANGLES, 0, g.count);
    }
  }
  function freeStock() { if (stock) for (const g of stock) { if (g.buf) gl.deleteBuffer(g.buf); if (g.own) gl.deleteTexture(g.tex); } stock = null; }
  // A section's sign: dark letters on warm white, with an orange rule like the beams.
  function signTex(text) {
    // Drawn at the sign's own shape (about 4.7 : 1), so the letters keep theirs.
    const c = document.createElement("canvas"); c.width = 1024; c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#f3efe6"; g.fillRect(0, 0, 1024, 256); g.fillStyle = "#c8642a"; g.fillRect(0, 226, 1024, 30);
    g.fillStyle = "#2b2a28"; g.font = "600 104px 'Segoe UI', system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.letterSpacing = "10px"; g.fillText(text, 512, 116, 960);
    return texture(0, 0, c, true);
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
  // On a long jump the far ones go by too fast to need them.
  const near = (i) => Math.abs(i - cur) < 2 || (rugs[i].t < 1 && Math.abs(i - cur) < 4);
  function hangUniforms(p, r, i) {
    // A rectangle hangs folded over its arm; a round rug folded so would lose a cap off its circle,
    // so it hangs whole in front of the arm, its top at the arm's.
    const over = r.round ? 0 : Math.PI * ARM_R + 0.06, x0 = r.body - over, len = 2 * r.body - over;
    const drop = 0.75 * 2 * r.body + ease(openOf(r)) * (len + 2 - 0.75 * 2 * r.body);
    // Full length is for the whole rack, so it stays as you turn. Opened out, a rug hangs to its own full length, fringe and all.
    const H = Math.max(0.2, drop), w = rolled(r);
    gl.uniform4f(p.U("uHang"), x0, H, ARM_R + 0.011, FOLD_R);
    // Rolled, it has no hem left to swing.
    gl.uniform4f(p.U("uMove"), r.sway * (1 - w), r.sway * 0.25 * (1 - w), 0.015 * (1 - w), r.phase);
    gl.uniform4f(p.U("uRoll"), look.roll ? 1 : 0, w * (2 * r.half - 0.03), r.half, LAYER);
    gl.uniform1f(p.U("uArm"), outOf(r)); gl.uniform1f(p.U("uEnd"), len + 0.016); gl.uniform1f(p.U("uTurn"), r.round ? 1 : 0);
    // The rugs behind hang at no turn, those turned aside at TURNED and a little more: the farther it
    // has swung from either, the more room its hem has that way.
    const gap = (a) => (a < Math.PI / 2 ? Math.sin(Math.max(0, a)) : 1 + 4 * (a - Math.PI / 2));
    gl.uniform2f(p.U("uGap"), gap(-r.angle), gap(r.angle - TURNED + 0.03));
  }
  // How far a rug has turned aside: that far it sinks toward the backdrop's colour.
  const dimOf = (p, r) => { const k = Math.min(1, Math.max(0, r.angle / TURNED)); gl.uniform1f(p.U("uDim"), 0.42 * k * k); gl.uniform3fv(p.U("uDimTo"), BACK[look.dark ? "dark" : "light"][1]); };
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
    const proj = mat.persp(0.62, w / h, 0.1, 90), rot = mat.mul(mat.rotX(cam.pitch), mat.rotY(-cam.yaw)), at = [tx + cam.x, cam.y + (rugs[cur] ? ARM_Y + 0.1 - visOf(rugs[cur], ease(seen)) * 0.47 : -0.08), 0];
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
    hangUniforms(p, r, i); dimOf(p, r);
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
      gl.uniform3fv(y.U("uL"), L0); gl.uniform3fv(y.U("uCam"), c.eye); gl.uniform1f(y.U("uPx"), (canvas.height * c.proj[5]) / 2); hangUniforms(y, r, i); dimOf(y, r);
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
  // The room behind the rack is drawn into two half-size pictures (blurred between them), kept per size.
  const behind = new Map();
  function behindOf(w, h) {
    const k = `${w}x${h}`;
    if (!behind.has(k)) {
      if (behind.size >= 2) { for (const t of behind.values()) t.forEach(freeTarget); behind.clear(); }
      behind.set(k, [target(w, h, true), target(w, h, true)]);
    }
    return behind.get(k);
  }
  function draw(w, h, fb, sh) {
    rugs.forEach((r, i) => { if (near(i)) yarnOf(r); });
    room = buildRoom();
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    drawShadow(sh);
    const c = camera(w, h), bk = BACK[look.dark ? "dark" : "light"];
    quadBuf = quadBuf || buf(new Float32Array([-1, -1, 3, -1, -1, 3]));
    const full = () => { attrs(P.back, quadBuf, 8, [["aP", 2, 0]]); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    // The room: backdrop, floor and its shadows, the warehouse. Behind the rack, out of focus.
    const bw = Math.max(1, w >> 1), bh = Math.max(1, h >> 1), [A, B] = behindOf(bw, bh), soft = A.ok && B.ok;
    const rw = soft ? bw : w, rh = soft ? bh : h;
    const backdrop = (q) => { gl.uniform2f(q.U("uRes"), rw, rh); gl.uniform3fv(q.U("uTop"), bk[0]); gl.uniform3fv(q.U("uBot"), bk[1]); gl.uniform3fv(q.U("uGlow"), bk[2]); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, soft ? A.fb : fb); gl.viewport(0, 0, rw, rh);
    gl.clearColor(0.3, 0.28, 0.25, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    use(P.back); backdrop(P.back);
    gl.depthMask(false); full(); gl.depthMask(true);
    const p = P.room; use(p);
    gl.uniformMatrix4fv(p.U("uProj"), false, c.proj); gl.uniformMatrix4fv(p.U("uView"), false, c.vw); gl.uniform3fv(p.U("uL"), L0); gl.uniform3fv(p.U("uCam"), c.eye);
    shadowOn(p, sh, 7); backdrop(p);
    gl.uniform1f(p.U("uFloorY"), FLOOR_AT); gl.uniform1f(p.U("uWallZ"), WALL_AT);
    attrs(p, roomBuf, 28, [["aP", 3, 0], ["aN", 3, 12], ["aK", 1, 24]]);
    gl.drawArrays(gl.TRIANGLES, 0, room.all);
    if (look.stock) drawStock(c, backdrop);
    if (soft) {
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      const q = P.blur; use(q); gl.uniform1i(q.U("tF"), 0);
      // Twice each way: about 1.5% of the picture's height.
      for (let k = 0; k < 2; k++) for (const [from, to, dx, dy] of [[A, B, 1, 0], [B, A, 0, 1]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); bind(0, from.tex);
        gl.uniform2f(q.U("uStep"), (dx * 1.6) / bw, (dy * 1.6) / bh);
        attrs(q, quadBuf, 8, [["aP", 2, 0]]); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h);
      const v = P.back2; use(v); bind(0, A.tex); gl.uniform1i(v.U("tF"), 0);
      gl.uniform1f(v.U("uVig"), look.dark ? 0.35 : 0.16); gl.uniform2f(v.U("uAsp"), w / h, 1);
      attrs(v, quadBuf, 8, [["aP", 2, 0]]); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
    }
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
    if (rugs[cur]) to(box, "tx", centreOf(rugs[cur]), 4.2, 1e-3);
    if (box.open !== openTo) { const d = Math.sign(openTo - box.open) * dt / 1.1; box.open = Math.abs(openTo - box.open) <= Math.abs(d) ? openTo : box.open + d; busy = true; }
    ({ glide, tx, open } = box);
    const sb = { seen }; to(sb, "seen", openOf(rugs[cur]), 4.2, 1e-3); seen = sb.seen;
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
    glide = turned();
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
    if (cur !== was || quick) { goal.x = goal.y = 0; refit(true); if (quick) cam.dist = goal.dist; }
    let k = 0;
    const order = rugs.map((_, j) => j); if (cur < was) order.reverse();
    for (const j of order) {
      const r = rugs[j], to = j < cur ? TURNED - 0.03 * (cur - j - 1) : 0;
      if (Math.abs(r.to - to) < 1e-6 && !quick) continue;
      const flips = (r.to < -1) !== (to < -1);
      r.from = r.angle; r.to = to; r.t = quick ? 1 : 0; r.wait = quick || !flips ? 0 : 0.13 * k++;
      if (quick) r.angle = to;
    }
    if (quick) { glide = turned(); if (rugs[cur]) tx = centreOf(rugs[cur]); seen = openOf(rugs[cur]); }
    onFront?.(cur);
    wake();
  }

  // ---- The pointer: drag to look round, wheel for the next rug, Ctrl+wheel or double-click to go close ----
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  function zoom(f, e) {
    const b = canvas.getBoundingClientRect(), d0 = goal.dist, d1 = clamp(d0 * f, 1.1, 7), k = Math.tan(0.31) * (d0 - d1);
    const nx = ((e.clientX - b.left) / b.width) * 2 - 1, ny = 1 - ((e.clientY - b.top) / b.height) * 2;
    goal.dist = d1;
    if (d1 >= home - 0.2) { goal.x = goal.y = 0; } else { goal.x = clamp(goal.x + nx * k * (b.width / b.height), -1.7, 1.7); goal.y = clamp(goal.y + ny * k, -1.6, 1.4); }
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
    if (goal.dist < home - 0.5) { goal.dist = home; goal.x = goal.y = 0; wake(); } else zoom(0.36, e);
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
    get front() { return cur; }, get open() { return openTo > 0; }, get round() { return !!rugs[cur]?.round; }, get moving() { return !!frame; },
    set(list, front = 0) { const keep = new Set(list.map((x) => x.rug).filter(Boolean)); rugs.filter((r) => !keep.has(r)).forEach(freeRug); rugs = list.map((x) => x.rug || (x.rug = makeRug(x))); freeStock(); go(front, true); },
    go, next: () => go(cur + 1), prev: () => go(cur - 1),
    full(on) { try { localStorage.setItem("motifloom.showroom.full", on ? "1" : "0"); } catch {}
      const close = goal.dist < home - 0.5; openTo = on ? 1 : 0; if (!close) { goal.dist = on ? fit(true) : home; goal.x = goal.y = 0; } wake(); },
    zoomBy(f) { const b = canvas.getBoundingClientRect(); zoom(f, { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }); },
    redraw: () => wake(),
    size(w, h) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; refit(false); } wake(); },
    run(on) { running = on; if (on) wake(); else { cancelAnimationFrame(frame); frame = 0; clearTimeout(fineT); } },
    // The view at rest, at its sharpest, as a PNG.
    picture() { clearTimeout(fineT); render(); renderFine(); return new Promise((r) => canvas.toBlob(r, "image/png")); },
    settle(n = 900) { for (let i = 0; i < n && step(0.016); i++); },
  };
}
