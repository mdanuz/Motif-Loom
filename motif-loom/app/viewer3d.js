// Lit material preview: a flat tiled view and a 3D view on cloth, a sphere or a column.
// Shading is GGX for the surface plus a Kajiya-Kay highlight across each thread, which is
// what makes silk and metal thread read differently from paint.

const VS = `
attribute vec3 aP; attribute vec3 aN; attribute vec3 aT; attribute vec3 aB; attribute vec2 aUV;
uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel; uniform vec2 uRep;
varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec3 vB; varying vec2 vUV;
void main() {
  vec4 w = uModel * vec4(aP, 1.0);
  mat3 m = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz);
  vP = w.xyz; vN = m * aN; vT = m * aT; vB = m * aB; vUV = aUV * uRep;
  gl_Position = uProj * uView * w;
}`;

const FS = `
precision highp float;
uniform sampler2D tAlb; uniform sampler2D tNrm; uniform sampler2D tDir; uniform sampler2D tOrm;
uniform vec3 uL; uniform vec3 uCam; uniform float uOrtho; uniform float uExposure;
varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec3 vB; varying vec2 vUV;
const float PI = 3.14159265;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec4 base = texture2D(tAlb, vUV);
  // Lace: holes are cut out. Clear holes write no depth, so the far side of the model
  // shows through them; thread edges blend.
  if (base.a < 0.08) discard;
  vec3 alb = pow(base.rgb, vec3(2.2));
  vec3 nt = texture2D(tNrm, vUV).xyz * 2.0 - 1.0;
  vec4 dr = texture2D(tDir, vUV);
  vec3 orm = texture2D(tOrm, vUV).rgb;
  float ao = orm.r, rough = clamp(orm.g, 0.05, 1.0), metal = orm.b, sheen = dr.b;

  vec3 Ng = normalize(vN);
  if (!gl_FrontFacing) Ng = -Ng;
  vec3 T = normalize(vT - Ng * dot(Ng, vT));
  vec3 B = normalize(vB - Ng * dot(Ng, vB) - T * dot(T, vB));
  vec3 N = normalize(T * nt.x + B * nt.y + Ng * max(nt.z, 0.05));

  // Thread direction, stored as a doubled angle so filtering never cancels it out.
  float ph = 0.5 * atan(dr.g * 2.0 - 1.0, dr.r * 2.0 - 1.0 + 1e-5);
  vec3 Td = T * cos(ph) + B * sin(ph);
  Td = normalize(Td - N * dot(N, Td));

  vec3 V = uOrtho > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(uCam - vP);
  vec3 L = normalize(uL);
  vec3 H = normalize(L + V);
  float ndl = max(dot(N, L), 0.0), ndv = max(dot(N, V), 1e-3), ndh = max(dot(N, H), 0.0), vdh = max(dot(V, H), 0.0);

  float a = rough * rough, a2 = a * a;
  float dd = ndh * ndh * (a2 - 1.0) + 1.0;
  float D = a2 / (PI * dd * dd);
  float k = (rough + 1.0) * (rough + 1.0) / 8.0;
  float Gs = ndl / (ndl * (1.0 - k) + k) * ndv / (ndv * (1.0 - k) + k);
  vec3 F0 = mix(vec3(0.04), alb, metal);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - vdh, 5.0);
  vec3 spec = D * Gs * F / (4.0 * ndv * max(ndl, 1e-3) + 1e-4);

  // Kajiya-Kay: a bright band across each thread, tinted by the thread colour.
  float th = dot(Td, H);
  float sinTH = sqrt(max(1.0 - th * th, 0.0));
  // Silk and wool scatter light inside the fibre, so their band is broad, soft and takes the
  // thread colour; only metal thread gets the tight, bright glint.
  float expo = mix(mix(8.0, 40.0, 1.0 - rough), mix(30.0, 220.0, 1.0 - rough), metal);
  float kk = pow(sinTH, expo) * (expo + 2.0) / (2.0 * PI) * mix(0.022, 0.05, metal);
  float kk2 = pow(sqrt(max(1.0 - pow(dot(Td, normalize(H + N * 0.25)), 2.0), 0.0)), expo * 0.4) * 0.05;
  vec3 tint = mix(vec3(1.0), alb / max(max(alb.r, alb.g), max(alb.b, 0.05)), 0.9 + 0.1 * metal);
  vec3 thread = (kk * tint + kk2 * alb) * sheen * smoothstep(0.0, 0.25, ndl);

  vec3 diffuse = alb * (1.0 - metal) / PI;
  // Cloth: light scatters through the fibres, so shading wraps softly past the terminator, and
  // loose fibres catch a soft rim of light at grazing angles. Rough non-metal surfaces only.
  float cloth = smoothstep(0.45, 0.8, rough) * (1.0 - metal);
  float w = 0.35 * cloth;
  float ndlW = max((dot(N, L) + w) / (1.0 + w), 0.0);
  // The rim follows the cloth surface, not each stitch, so steep stitch edges do not sparkle.
  float rim = pow(1.0 - max(dot(Ng, V), 0.0), 4.0) * cloth * smoothstep(-0.2, 0.4, dot(N, L));
  vec3 direct = diffuse * ndlW * 3.2 + (spec * (1.0 - 0.7 * sheen) + thread) * ndl * 3.2
    + rim * mix(alb, vec3(1.0), 0.35) * 0.55;
  float sky = 0.5 + 0.5 * N.y;
  vec3 amb = alb * (1.0 - metal) * mix(vec3(0.10, 0.09, 0.08), vec3(0.24, 0.24, 0.26), sky);
  vec3 R = reflect(-V, N);
  // A simple studio environment: dark floor, bright soft box above and in front.
  vec3 env = mix(vec3(0.06, 0.055, 0.05), vec3(0.75, 0.72, 0.66), smoothstep(-0.4, 0.9, R.y * 0.75 + R.z * 0.45));
  vec3 refl = env * F0 * (1.0 - rough * 0.6) * (0.35 + 0.95 * metal);
  vec3 col = (direct + (amb + refl) * ao) * uExposure;
  col = mix(col, col * ao, 0.5);
  gl_FragColor = vec4(pow(aces(col), vec3(1.0 / 2.2)), clamp(base.a * 1.6, 0.0, 1.0));
}`;

// ---- Meshes ----------------------------------------------------------------------

const TAU = Math.PI * 2;
const SHAPES = {
  plane: { seg: 1, aspect: [1, 1], f: (u, v) => [(u - 0.5) * 2, (0.5 - v) * 2, 0] },
  cloth: {
    seg: 220, aspect: [1, 1],
    f: (u, v) => {
      const x = (u - 0.5) * 2.2, y = (0.5 - v) * 2.2;
      const sag = 0.35 + 0.65 * v;
      const z = 0.11 * Math.sin(u * TAU * 1.5 + 0.7) * sag + 0.045 * Math.sin(u * TAU * 3 + v * 2.2) * sag
        - 0.08 * x * x + 0.02 * Math.sin(v * 9 + u * 4);
      return [x, y, z];
    },
  },
  sphere: {
    seg: 160, aspect: [2, 1],
    f: (u, v) => {
      const t = -u * TAU, p = Math.min(Math.max(v, 1e-3), 1 - 1e-3) * Math.PI;
      return [Math.sin(p) * Math.cos(t), Math.cos(p), Math.sin(p) * Math.sin(t)];
    },
  },
  column: {
    seg: 160, aspect: [2, 1],
    f: (u, v) => {
      const t = -u * TAU, r = 0.62 + 0.04 * Math.cos(v * TAU);
      return [r * Math.cos(t), (0.5 - v) * 2.1, r * Math.sin(t)];
    },
  },
};

function buildMesh(kind) {
  const S = SHAPES[kind], n = S.seg, e = 1e-4;
  const P = [], Nn = [], Tn = [], Bn = [], UV = [], I = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = i / n, v = j / n, p = S.f(u, v);
    const du = nrm(sub(S.f(u + e, v), S.f(u - e, v)));
    const dv = nrm(sub(S.f(u, v + e), S.f(u, v - e)));
    P.push(...p); Tn.push(...du); Bn.push(...dv); Nn.push(...nrm(cross(dv, du))); UV.push(u, v);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    I.push(a, c, b, b, c, d);
  }
  return { P: new Float32Array(P), N: new Float32Array(Nn), T: new Float32Array(Tn), B: new Float32Array(Bn), UV: new Float32Array(UV), I: new Uint32Array(I), aspect: S.aspect };
}

// ---- Matrices (column-major) -----------------------------------------------------

const mat = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  },
  persp(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
  },
  ortho(s) { return new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -0.1, 0, 0, 0, 0, 1]); },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  trans(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); },
};

// ---- Viewer ----------------------------------------------------------------------

export function createViewer(canvas) {
  const gl = canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  gl.getExtension("OES_element_index_uint");
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const U = (n) => gl.getUniformLocation(prog, n);
  ["tAlb", "tNrm", "tDir", "tOrm"].forEach((n, i) => gl.uniform1i(U(n), i));

  const textures = [0, 1, 2, 3].map(() => gl.createTexture());
  const meshes = {};
  const view = { shape: "cloth", yaw: -0.5, pitch: 0.25, dist: 4.2, lightAz: 2.3, lightEl: 0.75, repeat: 2, mode: "3d", ready: false };

  function mesh(kind) {
    if (meshes[kind]) return meshes[kind];
    const m = buildMesh(kind);
    const buf = (data, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
    meshes[kind] = { P: buf(m.P), N: buf(m.N), T: buf(m.T), B: buf(m.B), UV: buf(m.UV), I: buf(m.I, gl.ELEMENT_ARRAY_BUFFER), count: m.I.length, aspect: m.aspect };
    return meshes[kind];
  }

  function setMaps(maps) {
    [maps.alb, maps.nrm, maps.dir, maps.orm].forEach((data, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, textures[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, maps.n, maps.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    });
    view.ready = true;
  }

  function lightDir() {
    const { lightAz: a, lightEl: e } = view;
    return [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];
  }

  function render() {
    const w = canvas.width, h = canvas.height;
    gl.viewport(0, 0, w, h);
    if (view.backdrop === "light") gl.clearColor(0.86, 0.84, 0.8, 1);
    else gl.clearColor(0.085, 0.078, 0.065, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!view.ready) return;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const flat = view.mode === "lit";
    const m = mesh(flat ? "plane" : view.shape);
    const asp = w / h;
    let proj, vw, model, cam;
    if (flat) {
      proj = mat.ortho(1);
      if (asp !== 1) proj[0] /= asp;
      vw = mat.trans(0, 0, -2);
      model = mat.trans(0, 0, 0);
      cam = [0, 0, 2];
    } else {
      proj = mat.persp(0.62, asp, 0.1, 50);
      vw = mat.trans(0, 0, -view.dist);
      model = mat.mul(mat.rotX(view.pitch), mat.rotY(view.yaw));
      cam = [0, 0, view.dist];
    }
    gl.uniformMatrix4fv(U("uProj"), false, proj);
    gl.uniformMatrix4fv(U("uView"), false, vw);
    gl.uniformMatrix4fv(U("uModel"), false, model);
    gl.uniform2f(U("uRep"), view.repeat * m.aspect[0], view.repeat * m.aspect[1]);
    gl.uniform3fv(U("uL"), lightDir());
    gl.uniform3fv(U("uCam"), cam);
    gl.uniform1f(U("uOrtho"), flat ? 1 : 0);
    gl.uniform1f(U("uExposure"), 1.0);
    const attr = (name, b, size) => {
      const loc = gl.getAttribLocation(prog, name);
      if (loc < 0) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    attr("aP", m.P, 3); attr("aN", m.N, 3); attr("aT", m.T, 3); attr("aB", m.B, 3); attr("aUV", m.UV, 2);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.I);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
  }

  // Drag turns the model; Shift-drag (or any drag in the flat view) moves the light.
  let last = null, lightDrag = false;
  canvas.addEventListener("pointerdown", (e) => {
    if (view.brush) return; // the direction brush owns the pointer
    canvas.setPointerCapture(e.pointerId);
    last = [e.clientX, e.clientY];
    lightDrag = e.shiftKey || view.mode === "lit";
    canvas.classList.add("drag");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!last) return;
    const dx = (e.clientX - last[0]) / canvas.clientWidth, dy = (e.clientY - last[1]) / canvas.clientHeight;
    last = [e.clientX, e.clientY];
    if (lightDrag) {
      view.lightAz -= dx * 4;
      view.lightEl = Math.min(1.5, Math.max(0.05, view.lightEl - dy * 3));
    } else {
      view.yaw += dx * 4;
      view.pitch = Math.min(1.3, Math.max(-1.3, view.pitch + dy * 3));
    }
    render();
  });
  const end = () => { last = null; canvas.classList.remove("drag"); };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("wheel", (e) => {
    if (view.mode === "lit") return;
    e.preventDefault();
    view.dist = Math.min(9, Math.max(1.6, view.dist * Math.exp(e.deltaY * 0.001)));
    render();
  }, { passive: false });

  return { view, setMaps, render, gl };
}
