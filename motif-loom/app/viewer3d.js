// Lit material preview: a flat tiled view and a 3D view on cloth, a sphere, a folded blanket
// or a round rug.
// Shading is GGX for the surface plus a Kajiya-Kay highlight across each thread, which is
// what makes silk and metal thread read differently from paint.

const VS = `
attribute vec3 aP; attribute vec3 aN; attribute vec3 aT; attribute vec3 aB; attribute vec2 aUV; attribute vec2 aG;
uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel; uniform vec2 uRep; uniform vec2 uOff;
uniform float uShell; uniform float uFurLen; uniform float uGMax;
varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec3 vB; varying vec2 vUV; varying vec2 vG;
void main() {
  // Fur shells: copies of the surface pushed out along the normal, one per strand height. With
  // length painted longer somewhere, the shells reach that far (uGMax times the coat).
  vec4 w = uModel * vec4(aP + aN * uShell * uFurLen * uGMax, 1.0);
  mat3 m = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz);
  vP = w.xyz; vN = m * aN; vT = m * aT; vB = m * aB; vUV = aUV * uRep + uOff; vG = aG;
  gl_Position = uProj * uView * w;
}`;

const FS = `
precision highp float;
uniform sampler2D tAlb; uniform sampler2D tNrm; uniform sampler2D tDir; uniform sampler2D tOrm;
uniform vec3 uL; uniform vec3 uCam; uniform float uOrtho; uniform float uExposure;
uniform sampler2D tLoft; uniform float uShell; uniform float uFurLen;
uniform sampler2D tOver; uniform float uOver;
uniform sampler2D tGroom; uniform float uGroom; uniform float uGMax;
varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec3 vB; varying vec2 vUV; varying vec2 vG;
const float PI = 3.14159265;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  // Grooming painted on the model: R the length (0.5 = as made, up to twice), G the density
  // (the share of strands kept). Short or thinned fur also blurs the strands drawn in the
  // texture, so it reads as a low, velvety pile rather than the same strands cut off.
  vec2 gr = uGroom > 0.5 ? texture2D(tGroom, vG).rg : vec2(0.5, 1.0);
  float glen = gr.r * 2.0, gbias = clamp(max((1.0 - glen) * 2.0, (1.0 - gr.g) * 1.5), 0.0, 2.0);
  // Fur reads a touch blurred: real hairs are finer than the texture's pixels.
  float fb = uFurLen > 0.0 ? 0.6 : 0.0;
  vec4 base = texture2D(tAlb, vUV, gbias + fb);
  // Lace: holes are cut out. Clear holes write no depth, so the far side of the model
  // shows through them; thread edges blend.
  if (base.a < 0.08) discard;
  // A shell keeps only the strands that reach its height, and fades them out near their tips,
  // so the coat ends softly instead of in a hard cut.
  float furA = 1.0, sh = uShell;
  if (uShell > 0.0) {
    vec2 lo = texture2D(tLoft, vUV).rg;
    float lf = lo.r, ht = uShell * uGMax;
    if (lo.g > gr.g + 0.002) discard;
    float top = lf * glen;
    if (top < ht) discard;
    furA = clamp((top - ht) * 5.0 / max(glen, 0.2), 0.0, 1.0);
    sh = clamp(ht / max(glen, 1e-3), 0.0, 1.0);
  }
  vec3 alb = pow(base.rgb, vec3(2.2));
  vec3 nt = texture2D(tNrm, vUV, gbias + fb * 1.5).xyz * 2.0 - 1.0;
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
  // Fur: a broad, soft sheen across the coat, not a sharp glint on every hair.
  if (uFurLen > 0.0) expo = min(expo, 14.0);
  float kk = pow(sinTH, expo) * (expo + 2.0) / (2.0 * PI) * mix(0.022, 0.05, metal);
  float kk2 = pow(sqrt(max(1.0 - pow(dot(Td, normalize(H + N * 0.25)), 2.0), 0.0)), expo * 0.4) * 0.05;
  vec3 tint = mix(vec3(1.0), alb / max(max(alb.r, alb.g), max(alb.b, 0.05)), 0.9 + 0.1 * metal);
  vec3 thread = (kk * tint + kk2 * alb) * sheen * smoothstep(0.0, 0.25, ndl);

  vec3 diffuse = alb * (1.0 - metal) / PI;
  // Cloth: light scatters through the fibres, so shading wraps softly past the terminator and the
  // light that comes back out there is deeper in colour (it has passed through more dyed fibre).
  // Loose fibre ends standing off the surface give a soft, velvety sheen toward grazing angles
  // (a Charlie sheen lobe) instead of a plastic highlight. Rough non-metal surfaces only.
  float cloth = smoothstep(0.35, 0.75, rough) * (1.0 - metal);
  float w = 0.5 * cloth;
  float ndlW = max((dot(N, L) + w) / (1.0 + w), 0.0);
  vec3 scatter = alb * alb / max(max(alb.r, alb.g), max(alb.b, 0.02)) * max(ndlW - ndl, 0.0) * 0.6 * cloth;
  float sr = mix(0.6, 0.35, sheen); // sheen roughness: silkier piles get a tighter sheen
  float sinH = sqrt(max(1.0 - ndh * ndh, 0.0));
  float Dc = (2.0 + 1.0 / sr) * pow(sinH, 1.0 / sr) / (2.0 * PI);
  float Vc = 1.0 / (4.0 * (ndl + ndv - ndl * ndv) + 1e-3);
  vec3 sheenCol = mix(alb, sqrt(alb), 0.5) * (0.3 + 0.5 * sheen);
  // The sheen follows the cloth surface, not each stitch, so steep stitch edges do not sparkle.
  float flatV = max(dot(Ng, V), 0.0);
  vec3 velvet = sheenCol * Dc * Vc * ndl * cloth * smoothstep(0.0, 0.3, 1.0 - flatV * 0.6);
  vec3 direct = (diffuse * ndlW + scatter / PI) * 3.2
    + (spec * (1.0 - 0.7 * sheen) * (1.0 - 0.75 * cloth) + thread) * ndl * 3.2
    + velvet * 1.4;
  float sky = 0.5 + 0.5 * N.y;
  vec3 amb = alb * (1.0 - metal) * mix(vec3(0.10, 0.09, 0.08), vec3(0.24, 0.24, 0.26), sky);
  vec3 R = reflect(-V, N);
  // A simple studio environment: dark floor, bright soft box above and in front.
  vec3 env = mix(vec3(0.06, 0.055, 0.05), vec3(0.75, 0.72, 0.66), smoothstep(-0.4, 0.9, R.y * 0.75 + R.z * 0.45));
  vec3 refl = env * F0 * (1.0 - rough * 0.6) * (0.35 + 0.95 * metal) * (1.0 - 0.6 * cloth);
  vec3 col = (direct + (amb + refl) * ao) * uExposure;
  col = mix(col, col * ao, 0.5);
  if (uFurLen > 0.0) {
    // Fur shades itself: deep in the coat is darker than the tips. Lit from behind, light passes
    // through the outer hairs, so the coat glows at its edges.
    col *= mix(0.7, 1.0, sh);
    float edge = pow(1.0 - max(dot(Ng, V), 0.0), 2.5);
    float back = 0.35 + 0.65 * max(dot(-L, V), 0.0);
    col += alb * edge * back * sh * 1.4 * uExposure;
  }
  vec3 outc = pow(aces(col), vec3(1.0 / 2.2));
  // Direction strokes painted onto the model (the brush in the 3D view).
  if (uOver > 0.5) { vec4 o = texture2D(tOver, vUV); outc = mix(outc, o.rgb, o.a); }
  gl_FragColor = vec4(outc, clamp(base.a * 1.6, 0.0, 1.0) * furA);
}`;

// The floor under a rug (rug realism): photo-scanned floors (app/floors, CC0 scans from Poly Haven
// and ambientCG), tiled against the rug's own size a little finer than the scans' own size (planks
// and grain read better under a rug), marble as 60 cm tiles, with a soft contact
// shadow round the rug, lit by the same light, fading out into the backdrop.
//   [key, label, size of the scan in metres, group, average colour (shown while it loads),
//    slab joints every so many metres (0: the scan has its own), polish 0..1]
export const FLOORS = [
  ["oak", "Oak planks", 1.1, "floor", "#806042", 0, 0.35], ["pale", "Pale oak", 1.26, "floor", "#b88862", 0, 0.3],
  ["walnut", "Walnut", 1.3, "floor", "#412417", 0, 0.35], ["herringbone", "Herringbone", 2.21, "floor", "#93704d", 0, 0.5],
  ["parquet", "Parquet", 1.46, "floor", "#775c33", 0, 0.45], ["concrete", "Concrete", 1.3, "floor", "#553c29", 0, 0.25],
  ["terracotta", "Terracotta", 1.35, "floor", "#4d271a", 0, 0.15], ["slate", "Slate", 1.49, "floor", "#2a1e1e", 0, 0.5],
  ["terrazzo", "Terrazzo", 1.3, "floor", "#896d57", 0, 0.6], ["checker", "Checkered marble", 1.95, "floor", "#796f6b", 0, 0.8],
  ["w_natural", "Natural oak", 1.1, "wood", "#9b8063", 0, 0.45], ["w_lightoak", "Light oak", 1.17, "wood", "#9b7b5d", 0, 0.4],
  ["w_blond", "Blond planks", 1.29, "wood", "#b17e4e", 0, 0.4], ["w_golden", "Golden oak", 1.35, "wood", "#9a7248", 0, 0.45],
  ["w_honey", "Worn honey oak", 1.3, "wood", "#89582f", 0, 0.25], ["w_brown", "Brown planks", 1.3, "wood", "#6c4314", 0, 0.35],
  ["w_dark", "Dark walnut", 1.32, "wood", "#51310b", 0, 0.35], ["w_diagonal", "Diagonal parquet", 1.53, "wood", "#a46636", 0, 0.5],
  ["w_chevron", "Chevron", 1.17, "wood", "#99795c", 0, 0.45], ["w_basket", "Basket-weave parquet", 1.3, "wood", "#59360e", 0, 0.5],
  ["m_statuario", "Statuario look", 0.96, "marble", "#e0ddd7", 0.6, 1], ["m_carrara", "Carrara look", 0.96, "marble", "#b0b7c9", 0.6, 1],
  ["m_vagli", "Bardiglio look", 0.96, "marble", "#acadb6", 0.6, 1], ["m_calacatta", "Calacatta Gold look", 0.96, "marble", "#e6ded4", 0.6, 1],
  ["m_botticino", "Botticino look", 0.96, "marble", "#c3ad89", 0.6, 1], ["m_emperador", "Emperador look", 0.96, "marble", "#987555", 0.6, 1],
  ["m_marquina", "Nero Marquina look", 0.96, "marble", "#3d3f3e", 0.6, 1], ["m_verde", "Verde look", 0.96, "marble", "#111614", 0.6, 1],
  ["m_bardiglio", "Rosa Perlino look", 0.96, "marble", "#a59794", 0.6, 1], ["m_sodalite", "Sodalite blue look", 0.96, "marble", "#575e64", 0.6, 1],
  ["o_white", "White onyx", 0.84, "marble", "#cdcbc8", 0.6, 1], ["o_honey", "Honey onyx", 0.84, "marble", "#c79867", 0.6, 1],
  ["o_rosso", "Rosso onyx", 0.84, "marble", "#917469", 0.6, 1], ["t_classic", "Travertine", 0.96, "marble", "#dfcbac", 0.6, 0.4],
  ["t_rosso", "Red travertine", 0.96, "marble", "#b96939", 0.6, 0.4],
];
// Floors picked before the scans: the nearest scan.
export const FLOOR_ALIASES = { chevron: "herringbone", marble: "m_carrara" };
export const floorOf = (k) => FLOORS.find((f) => f[0] === (FLOOR_ALIASES[k] || k)) || (/^m_/.test(k || "") ? FLOORS.find((f) => f[0] === "m_carrara") : FLOORS[0]);

const VS_FLOOR = `
attribute vec3 aP;
uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel;
varying vec3 vL; varying vec3 vW;
void main() { vec4 w = uModel * vec4(aP, 1.0); vL = aP; vW = w.xyz; gl_Position = uProj * uView * w; }`;
const FS_FLOOR = `
precision highp float;
uniform vec3 uL; uniform vec2 uRug; uniform float uRound; uniform vec3 uBack; uniform mat4 uModel; uniform vec3 uCam;
uniform sampler2D tFC; uniform sampler2D tFR; uniform float uReady; uniform vec3 uAvg;
uniform float uMPU; uniform float uSize; uniform float uJoint; uniform float uPolish;
varying vec3 vL; varying vec3 vW;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 p = vL.xz, m = p * uMPU; // m: metres on the floor
  vec2 uv = m / uSize;
  float joint = 1.0;
  if (uJoint > 0.0) {
    // Stone in large slabs: each slab cut from a different part of the block, fine joints between.
    vec2 c = floor(m / uJoint), f = fract(m / uJoint) * uJoint, e = min(f, uJoint - f);
    uv += vec2(h2(c), h2(c + 7.3)) * 3.0;
    joint = mix(0.72, 1.0, smoothstep(0.0006, 0.0022, min(e.x, e.y)));
  }
  vec3 base = uReady > 0.5 ? texture2D(tFC, uv).rgb : uAvg;
  float rough = uReady > 0.5 ? texture2D(tFR, uv).r : 0.6;
  base *= joint;
  // Light: the same light as the rug; polished floors catch a tighter, brighter highlight and
  // reflect the room at grazing angles.
  vec3 N = normalize((uModel * vec4(0.0, 1.0, 0.0, 0.0)).xyz), L = normalize(uL), V = normalize(uCam - vW), H = normalize(L + V);
  float lit = 0.5 + 0.55 * max(dot(N, L), 0.0);
  float gloss = mix(8.0, 260.0, (1.0 - rough) * uPolish);
  float spec = pow(max(dot(N, H), 0.0), gloss) * (1.0 - rough) * (0.15 + 0.6 * uPolish);
  float fres = (0.03 + 0.6 * pow(1.0 - max(dot(N, V), 0.0), 5.0)) * (1.0 - rough) * uPolish;
  // A soft contact shadow only right at the rug's edge: a rug sits flat, it casts little.
  vec3 Lm = normalize((vec4(uL, 0.0) * uModel).xyz);
  vec2 q = p + Lm.xz * 0.01;
  float d = uRound > 0.5 ? length(q) - uRug.x : length(max(abs(q) - uRug, 0.0)) + min(max(abs(q).x - uRug.x, abs(q).y - uRug.y), 0.0);
  d = max(d, 0.0);
  float shade = 1.0 - 0.3 * exp(-d * 55.0) - 0.1 * exp(-d * 9.0);
  vec3 col = (base * lit + spec) * shade;
  col = mix(col, mix(uBack, vec3(0.9), 0.3), fres);
  float fade = smoothstep(3.0, 4.4, length(p));
  gl_FragColor = vec4(mix(col, uBack, fade), 1.0);
}`;

// Picking: the texture coordinate under the pointer, packed into the colour (u in 16 bits,
// v in 15 bits, alpha >= 128 marks a hit), so the direction brush can paint on the model.
const FS_PICK = `
precision highp float;
uniform sampler2D tAlb; uniform float uPickG;
varying vec2 vUV; varying vec2 vG;
void main() {
  if (texture2D(tAlb, vUV).a < 0.08) discard;
  // The tile coordinate, or (for grooming) the place on the model's own paint layout.
  vec2 f = uPickG > 0.5 ? clamp(vG, 0.0, 0.9999) : fract(vUV);
  float u = floor(f.x * 65535.0), v = floor(f.y * 32767.0);
  gl_FragColor = vec4(floor(u / 256.0) / 255.0, mod(u, 256.0) / 255.0, floor(v / 128.0) / 255.0, (128.0 + mod(v, 128.0)) / 255.0);
}`;

// Edge strands: real hairs as fine lines, rooted on the model, shown where the surface turns away
// from the eye, so the coat breaks the outline instead of ending in a smooth edge.
const VS_HAIR = `
attribute vec3 aP; attribute vec3 aN; attribute vec4 aC;
uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel; uniform vec3 uCam;
varying vec3 vC; varying float vT; varying float vA; varying vec3 vN; varying vec3 vV;
void main() {
  vec4 w = uModel * vec4(aP, 1.0);
  mat3 m = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz);
  vN = normalize(m * aN);
  vV = normalize(uCam - w.xyz);
  // Shown on the outline only; facing hairs are covered by the shells already.
  vA = 1.0 - smoothstep(0.12, 0.5, abs(dot(vN, vV)));
  vC = aC.rgb; vT = aC.a;
  gl_Position = uProj * uView * w;
}`;
const FS_HAIR = `
precision highp float;
uniform vec3 uL;
varying vec3 vC; varying float vT; varying float vA; varying vec3 vN; varying vec3 vV;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  if (vA < 0.01) discard;
  vec3 alb = pow(vC, vec3(2.2)), L = normalize(uL);
  float wrap = max((dot(vN, L) + 0.5) / 1.5, 0.0);
  // Lit from behind, light passes through the hairs on the outline, so they glow.
  float back = max(dot(-L, vV), 0.0);
  vec3 col = alb * (0.18 + 1.0 * wrap) * mix(0.6, 1.0, vT) + alb * back * 0.9 * vT;
  gl_FragColor = vec4(pow(aces(col), vec3(1.0 / 2.2)), vA * pow(1.0 - vT, 0.7) * 0.85);
}`;

// ---- Meshes ----------------------------------------------------------------------

const TAU = Math.PI * 2;
// Texture coordinates for the multi-part shapes are lengths on the model divided by this, so
// one tile covers as much of them as it does of the cloth, and nothing is stretched.
const TILE = 2.2;
const DEFAULT_CAM = { pitch: 0.25, dist: 4.2 };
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
  blanket: {
    // A folded blanket, two folds stacked: like a product shot of bedding.
    cam: { pitch: 0.42, dist: 4.3 },
    parts: [...slab(2.06, 1.42, 0.38, -0.2, 0.02, 0.05), ...slab(2.0, 1.36, 0.38, 0.2, 0, 0.08)],
  },
  rug: {
    // A round rug, seen from above at an angle.
    cam: { pitch: 0.85, dist: 4.4 },
    parts: roundRug(1.3, 0.022, 0.011),
  },
  // A sitting teddy bear made of soft ellipsoids, each mapped by its own lengths so plush and fur
  // keep the same scale all over. Poles sit where parts join, at the crown, the snout tip and the
  // paw ends, where a real plush has its whorls and seams anyway.
  teddy: {
    cam: { pitch: 0.12, dist: 4.8 },
    parts: (() => {
      const P = [];
      for (const s of [1, -1]) {
        P.push(blob([0.3 * s, 0.93, -0.02], [0.15, 0.065, 0.14], [0.25 * s, 0.15, 1]));   // ear
        P.push(blob([0.56 * s, -0.12, 0.12], [0.17, 0.33, 0.17], [0.6 * s, -0.7, 0.35]));  // arm
        P.push(blob([0.3 * s, -0.9, 0.28], [0.21, 0.34, 0.21], [0.15 * s, -0.25, 1]));     // leg
      }
      P.push(blob([0, -0.35, 0], [0.56, 0.68, 0.48], [0, 1, 0]));      // body
      P.push(blob([0, 0.55, 0.05], [0.46, 0.42, 0.42], [0, 1, 0]));    // head
      P.push(blob([0, 0.46, 0.42], [0.2, 0.17, 0.15], [0, -0.1, 1]));  // snout
      return P;
    })(),
  },
  // A square cushion, front and back sewn together round the edge: full in the middle, sides
  // drawn in a little, corners pointed, as a stuffed pillow is.
  pillow: {
    cam: { pitch: 0.18, dist: 4.4 },
    parts: [pillowFace(1), pillowFace(-1)],
  },
  // The same rug for a round-rug design: the whole texture once across the disc, centred
  // (offset by half a tile in the shader), so the rug's own edge and fringe show.
  rugDecal: {
    cam: { pitch: 0.85, dist: 4.4 },
    parts: roundRug(1.3, 0.022, 0.011, true),
  },
};

// An ellipsoid part centred at c, radii [across, along ax, across], its poles on the axis ax.
// Texture coordinates are lengths round and along it, over TILE.
function blob(c, [ra, rb, rc], ax) {
  const n = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const Y = n(ax), X = n(cr(Math.abs(Y[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], Y)), Z = cr(X, Y);
  const round = Math.PI * (ra + rc), along = Math.PI * Math.sqrt((rb * rb + ((ra + rc) / 2) ** 2) / 2);
  return {
    seg: [Math.max(24, Math.round(round * 40)), Math.max(16, Math.round(along * 40))], c,
    f: (u, v) => {
      const th = u * TAU, ph = Math.min(Math.max(v, 1e-3), 1 - 1e-3) * Math.PI;
      const a = ra * Math.sin(ph) * Math.cos(th), b = rb * Math.cos(ph), d = rc * Math.sin(ph) * Math.sin(th);
      return [0, 1, 2].map((q) => c[q] + X[q] * a + Y[q] * b + Z[q] * d);
    },
    uv: (u, v) => [(u * round) / TILE, (v * along) / TILE],
  };
}

// One face of the pillow (sg 1 front, -1 back). Grid points crowd toward the seam, where the face
// turns sharply. Texture coordinates are roughly lengths across the face, over TILE.
function pillowFace(sg) {
  const W = 0.9, H = 0.36, k = 0.12;
  const ease = (u) => { const w = 2 * u - 1; return Math.sign(w) * (1 - (1 - Math.abs(w)) ** 1.7); };
  const at = (u, v) => {
    const s = ease(u), t = ease(v);
    const x = W * s * (1 - k * (1 - t * t)), y = W * t * (1 - k * (1 - s * s));
    const bulge = Math.pow(Math.max(0, 1 - s * s), 0.5) * Math.pow(Math.max(0, 1 - t * t), 0.5);
    // A little sag and a soft dimple, so it is not a perfect solid.
    const z = sg * H * bulge * (1 + 0.04 * Math.sin(3.1 * s + 1.3) * Math.cos(2.7 * t));
    return [sg * x, y - 0.03 * bulge, z];
  };
  // Lengths across the face grow where it bulges: the distance over the dome, about pi/2 of a
  // flat span at the centre line.
  return {
    seg: [150, 150], c: [0, 0, 0], f: at,
    uv: (u, v) => { const p = at(u, v), s = ease(u), t = ease(v); return [(sg * p[0] * (1 + 0.28 * (1 - t * t))) / TILE, (-p[1] * (1 + 0.28 * (1 - s * s))) / TILE]; },
  };
}

// A loop round a stadium (a box with fully rounded front and back) in the z-y plane, by arc
// length: [z, y, outward nz, outward ny]. Starts at the back of the top and runs forward.
function stadium(D, r) {
  const L = D - 2 * r, P = 2 * L + TAU * r;
  return {
    P,
    at(s) {
      s = ((s % P) + P) % P;
      if (s < L) return [-L / 2 + s, r, 0, 1];
      s -= L;
      if (s < Math.PI * r) { const a = s / r; return [L / 2 + r * Math.sin(a), r * Math.cos(a), Math.sin(a), Math.cos(a)]; }
      s -= Math.PI * r;
      if (s < L) return [L / 2 - s, -r, 0, -1];
      const a = (s - L) / r;
      return [-L / 2 - r * Math.sin(a), -r * Math.cos(a), -Math.sin(a), -Math.cos(a)];
    },
  };
}

// One fold of a blanket: cloth wrapped round a soft slab (width W, depth D, thickness H) whose
// ends are rounded too. The print runs on round the fold and over the ends without a break.
function slab(W, D, H, yc, zc, puff) {
  const r = H / 2, Wb = W - 2 * r, st = stadium(D, r);
  const soft = (x) => 1 + puff * (1 - Math.min(1, (x / (W / 2)) ** 2));
  const c = [0, yc, zc];
  const body = {
    seg: [100, 180], c,
    f: (u, v) => { const x = (u - 0.5) * Wb, [z, y] = st.at(v * st.P); return [x, yc + y * soft(x), zc + z]; },
    uv: (u, v) => [((u - 0.5) * Wb) / TILE, (v * st.P) / TILE],
  };
  const cap = (sg) => ({
    seg: [12, 180], c,
    f: (u, v) => {
      const a = u * Math.PI / 2, d = r * (1 - Math.cos(a)), [z, y, nz, ny] = st.at(v * st.P);
      const x = sg * (Wb / 2 + r * Math.sin(a));
      return [x, yc + (y - ny * d) * soft(x), zc + z - nz * d];
    },
    uv: (u, v) => [(sg * (Wb / 2 + r * u * Math.PI / 2)) / TILE, (v * st.P) / TILE],
  });
  return [body, cap(1), cap(-1)];
}

// How a rug lies on the floor (rug realism): low ripples lifting off the floor along its length,
// and corners curling up, some more than others. Only ever up: the floor is under it.
function rugLift(x, z, A, B, wave, curl) {
  let y = 0;
  if (wave > 0) {
    const s1 = Math.sin(x * 2.3 + 0.9) * Math.cos(z * 1.2 - 0.4), s2 = Math.sin(x * 4.1 - z * 2.2 + 1.7);
    const r = Math.max(0, 0.75 * s1 + 0.45 * s2 - 0.15);
    y += wave * 0.09 * r * r;
  }
  if (curl > 0 && B > 0) {
    const w = [1, 0.35, 0.65, 0.2], rad = Math.min(A, B) * 0.55;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], k) => {
      const d = Math.hypot(x - sx * A, z - sz * B);
      if (d < rad) y += curl * 0.22 * w[k] * (1 - d / rad) ** 2;
    });
  }
  return y;
}
const lifted = (f, A, B, wave, curl) => (u, v) => { const p = f(u, v); return [p[0], p[1] + rugLift(p[0], p[2], A, B, wave, curl), p[2]]; };

// A round rug: flat top with a rounded edge (printed straight down from above), a rim and an
// underside.
function roundRug(R, t, b, decal = false, wave = 0) {
  const k = (R - b) / (R - b + (Math.PI * b) / 2), c = [0, 0, 0];
  const planar = decal ? (p) => [p[0] / (2 * R), p[2] / (2 * R)] : (p) => [p[0] / TILE, p[2] / TILE];
  const top = {
    seg: [80, 260], c,
    f: (u, v) => {
      const uu = 0.003 + 0.997 * u, th = -v * TAU;
      let rho, y;
      if (uu < k) { rho = (uu / k) * (R - b); y = t / 2; } else {
        const a = ((uu - k) / (1 - k)) * Math.PI / 2;
        rho = R - b + b * Math.sin(a); y = t / 2 - b * (1 - Math.cos(a));
      }
      return [rho * Math.cos(th), y, rho * Math.sin(th)];
    },
  };
  top.uv = (u, v) => planar(top.f(u, v));
  const rim = {
    seg: [260, 2], c,
    f: (u, v) => { const th = -u * TAU, y = t / 2 - b - v * (t - b); return [R * Math.cos(th), y, R * Math.sin(th)]; },
    // On a decal the rim takes the colour just inside the rug's edge (its binding).
    uv: decal ? (u) => [Math.cos(-u * TAU) * 0.497, Math.sin(-u * TAU) * 0.497] : (u, v) => [(u * TAU * R) / TILE, (b + v * (t - b)) / TILE],
  };
  const bottom = {
    seg: [12, 200], c,
    f: (u, v) => { const rho = (0.003 + 0.997 * u) * R, th = v * TAU; return [rho * Math.cos(th), -t / 2, rho * Math.sin(th)]; },
  };
  bottom.uv = (u, v) => planar(bottom.f(u, v));
  // Lift every part the same way, so the rug keeps its thickness where it ripples.
  if (wave > 0) for (const part of [top, rim, bottom]) { const f0 = part.f, uv0 = part.uv; part.f = lifted(f0, 0, 0, wave, 0); if (uv0 === undefined) part.uv = (u, v) => planar(f0(u, v)); }
  return [top, rim, bottom];
}

// A rectangular rug for a rectangular-rug design: a soft slab (rounded top edge, a rim, an
// underside) the size of the rug's body, with the fringe lying flat beyond each short end. The
// whole texture maps once across it, centred, as for the round rug decal. Built per proportion.
function rectRug(A, ratio, fringe, t, b, wave = 0, curl = 0) {
  const B = A * ratio, Ab = A - fringe * B, c = [0, 0, 0];
  const planar = (p) => [p[0] / (2 * A), p[2] / (2 * A)];
  // Thickness falls away over the last b of the edge, on a quarter circle.
  const edgeY = (x, z) => {
    const d = Math.min(Ab - Math.abs(x), B - Math.abs(z));
    return d >= b ? t / 2 : t / 2 - (b - Math.sqrt(Math.max(0, b * b - (b - d) * (b - d))));
  };
  // Grid points crowd towards the edges, where the rounding is.
  const ease = (u) => { const w = 2 * u - 1; return (Math.sign(w) * (1 - (1 - Math.abs(w)) ** 1.6)) / 2 + 0.5; };
  const top = {
    seg: [260, Math.max(60, Math.round(260 * ratio))], c,
    f: (u, v) => { const x = (ease(u) - 0.5) * 2 * Ab, z = (ease(v) - 0.5) * 2 * B; return [x, edgeY(x, z), z]; },
  };
  top.uv = (u, v) => planar(top.f(u, v));
  const P = 4 * Ab + 4 * B;
  const around = (u) => {
    let s2 = u * P;
    if (s2 < 2 * Ab) return [-Ab + s2, -B];
    s2 -= 2 * Ab;
    if (s2 < 2 * B) return [Ab, -B + s2];
    s2 -= 2 * B;
    if (s2 < 2 * Ab) return [Ab - s2, B];
    s2 -= 2 * Ab;
    return [-Ab, B - s2];
  };
  const rim = {
    seg: [400, 2], c,
    f: (u, v) => { const [x, z] = around(u); return [x, t / 2 - b - v * (t - b), z]; },
    // The rim takes the colour just inside the rug's edge (its binding).
    uv: (u) => { const [x, z] = around(u); return planar([x * 0.993, 0, z * 0.993]); },
  };
  const bottom = {
    seg: [8, 8], c,
    f: (u, v) => [(u - 0.5) * 2 * Ab, -t / 2, (v - 0.5) * 2 * B],
  };
  bottom.uv = (u, v) => planar(bottom.f(u, v));
  const parts = [top, rim, bottom];
  // Texture coordinates stay where they were flat; only the shape lifts.
  if (wave > 0 || curl > 0) for (const part of parts) { const f0 = part.f, uv0 = part.uv; part.uv = uv0; part.f = lifted(f0, Ab, B, wave, curl); }
  if (Ab < A - 1e-4) {
    for (const sg of [-1, 1]) {
      const fr = {
        seg: [8, 40], c: [sg * (Ab + A) / 2, -1, 0],
        f: (u, v) => [sg * (Ab + u * (A - Ab)), -t / 2 + 0.004, (v - 0.5) * 2 * B],
      };
      fr.uv = (u, v) => planar(fr.f(u, v));
      if (wave > 0 || curl > 0) { const f0 = fr.f; fr.f = (u, v) => { const p = f0(u, v); return [p[0], p[1] + rugLift(sg * Ab, p[2], Ab, B, wave, curl) * (1 - u), p[2]]; }; }
      parts.push(fr);
    }
  }
  return parts;
}

function buildMesh(kind) {
  let S = SHAPES[kind];
  if (!S && kind.startsWith("rect:")) {
    const [, ratio, fringe, wave = 0, curl = 0] = kind.split(":").map(Number);
    S = { parts: rectRug(1.4, ratio, fringe, 0.022, 0.011, wave, curl) };
  }
  if (!S && kind.startsWith("rugDecal:")) {
    const wave = Number(kind.split(":")[1]) || 0;
    S = { cam: SHAPES.rugDecal.cam, parts: roundRug(1.3, 0.022, 0.011, true, wave) };
  }
  const e = 1e-4;
  const parts = S.parts || [{ seg: [S.seg, S.seg], f: S.f, uv: (u, v) => [u * S.aspect[0], v * S.aspect[1]] }];
  const P = [], Nn = [], Tn = [], Bn = [], UV = [], G = [], I = [];
  // Each part also gets a cell of its own on a paint layout (a grid, one cell per part), so
  // grooming painted on one part never shows on another.
  const cells = Math.ceil(Math.sqrt(parts.length)), pad = 0.02;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const nrm = (a) => { const l = Math.hypot(...a); return l > 1e-12 ? a.map((x) => x / l) : null; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  parts.forEach((part, pi) => {
    const gx = pi % cells, gy = Math.floor(pi / cells);
    const [nu, nv] = part.seg, f = part.f, uvf = part.uv, base = P.length / 3;
    // Closed shapes give a centre; each part's normals (and winding) then face away from it.
    let flip = false;
    if (part.c) {
      const p = f(0.5, 0.5), n0 = cross(sub(f(0.5, 0.5 + e), f(0.5, 0.5 - e)), sub(f(0.5 + e, 0.5), f(0.5 - e, 0.5)));
      flip = dot(n0, sub(p, part.c)) < 0;
    }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v);
      const pu = sub(f(u + e, v), f(u - e, v)), pv = sub(f(u, v + e), f(u, v - e));
      const t0 = uvf(u, v), tu = uvf(u + e, v), tu0 = uvf(u - e, v), tv = uvf(u, v + e), tv0 = uvf(u, v - e);
      const a = tu[0] - tu0[0], bb = tu[1] - tu0[1], c = tv[0] - tv0[0], d = tv[1] - tv0[1], det = a * d - bb * c;
      // Tangent and bitangent follow the texture's own axes, so relief and thread direction
      // line up with the print on every part.
      let T = pu, B = pv;
      if (Math.abs(det) > 1e-14) {
        T = [0, 1, 2].map((q) => (pu[q] * d - pv[q] * bb) / det);
        B = [0, 1, 2].map((q) => (pv[q] * a - pu[q] * c) / det);
      }
      let N = nrm(cross(pv, pu)) || nrm(part.c ? sub(p, part.c) : [0, 1, 0]) || [0, 1, 0];
      if (flip) N = N.map((x) => -x);
      P.push(...p); Tn.push(...(nrm(T) || [1, 0, 0])); Bn.push(...(nrm(B) || [0, 1, 0])); Nn.push(...N); UV.push(t0[0], t0[1]);
      G.push((gx + pad + u * (1 - 2 * pad)) / cells, (gy + pad + v * (1 - 2 * pad)) / cells);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
    }
  });
  return { G: new Float32Array(G), P: new Float32Array(P), N: new Float32Array(Nn), T: new Float32Array(Tn), B: new Float32Array(Bn), UV: new Float32Array(UV), I: new Uint32Array(I), aspect: [1, 1] };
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
  const link = (fs) => {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  const prog = link(FS), pickProg = link(FS_PICK);
  const floorProg = gl.createProgram();
  gl.attachShader(floorProg, sh(gl.VERTEX_SHADER, VS_FLOOR));
  gl.attachShader(floorProg, sh(gl.FRAGMENT_SHADER, FS_FLOOR));
  gl.linkProgram(floorProg);
  if (!gl.getProgramParameter(floorProg, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(floorProg));
  let floorBuf = null;
  // The floor: a big square just under the rug, drawn before it, with the rug's model matrix.
  function drawFloor(proj) {
    if (!floorBuf) {
      floorBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, floorBuf);
      const y = -0.0115, S = 4.5;
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-S, y, -S, S, y, -S, -S, y, S, S, y, -S, S, y, S, -S, y, S]), gl.STATIC_DRAW);
    }
    gl.useProgram(floorProg);
    const F = (nm) => gl.getUniformLocation(floorProg, nm);
    gl.uniformMatrix4fv(F("uProj"), false, proj.proj);
    gl.uniformMatrix4fv(F("uView"), false, proj.vw);
    gl.uniformMatrix4fv(F("uModel"), false, proj.model);
    gl.uniform3fv(F("uL"), lightDir());
    gl.uniform3fv(F("uCam"), proj.cam);
    const fl = floorOf(view.floorKind), tx = floorTex(fl[0]), c3 = (h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16) / 255);
    gl.uniform1f(F("uReady"), tx.ready ? 1 : 0);
    gl.uniform3fv(F("uAvg"), c3(fl[4]));
    // Tile size from the Floor menu scales the scan and its joints together.
    const fs = Math.min(3, Math.max(0.25, view.floorScale || 1));
    gl.uniform1f(F("uSize"), fl[2] * fs); gl.uniform1f(F("uJoint"), fl[5] * fs); gl.uniform1f(F("uPolish"), fl[6]);
    // Units 6 and 7 for the floor's maps while it draws; their own textures go back after.
    gl.activeTexture(gl.TEXTURE6); const keep6 = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, tx.c);
    gl.activeTexture(gl.TEXTURE7); const keep7 = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, tx.r);
    gl.uniform1i(F("tFC"), 6); gl.uniform1i(F("tFR"), 7);
    const A = 1.4, B = view.rugRatio ? A * view.rugRatio : 1.3;
    gl.uniform2f(F("uRug"), view.rugRatio ? A - (view.rugFringe || 0) * B : 1.3, view.rugRatio ? B : 1.3);
    // Metres per model unit, from the rug's real length (its longest side, in cm).
    gl.uniform1f(F("uMPU"), ((view.rugCm || 200) / 100) / (2 * (view.rugRatio ? Math.max(A, B) : 1.3)));
    gl.uniform1f(F("uRound"), view.rugRatio ? 0 : 1);
    gl.uniform3fv(F("uBack"), view.backdrop === "light" ? [0.86, 0.84, 0.8] : [0.06, 0.063, 0.071]);
    gl.bindBuffer(gl.ARRAY_BUFFER, floorBuf);
    const loc = gl.getAttribLocation(floorProg, "aP");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disableVertexAttribArray(loc);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, keep6);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, keep7);
    gl.useProgram(prog); cur = prog;
  }
  // The floor's colour and roughness scans, loaded the first time each is shown.
  const floorTexs = new Map();
  function floorTex(key) {
    if (floorTexs.has(key)) return floorTexs.get(key);
    const t = { c: gl.createTexture(), r: gl.createTexture(), ready: false };
    floorTexs.set(key, t);
    let n = 0;
    const load = (tex, file) => {
      const img = new Image();
      img.onload = () => {
        gl.activeTexture(gl.TEXTURE6);
        const keep = gl.getParameter(gl.TEXTURE_BINDING_2D);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        gl.bindTexture(gl.TEXTURE_2D, keep);
        if (++n === 2) { t.ready = true; render(); }
      };
      img.src = new URL(`./floors/${file}`, import.meta.url).href;
    };
    load(t.c, key + "_c.jpg"); load(t.r, key + "_r.jpg");
    return t;
  }
  const hairProg = gl.createProgram();
  gl.attachShader(hairProg, sh(gl.VERTEX_SHADER, VS_HAIR));
  gl.attachShader(hairProg, sh(gl.FRAGMENT_SHADER, FS_HAIR));
  gl.linkProgram(hairProg);
  if (!gl.getProgramParameter(hairProg, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(hairProg));
  let cur = prog;
  const U = (n) => gl.getUniformLocation(cur, n);
  gl.useProgram(pickProg); cur = pickProg; gl.uniform1i(U("tAlb"), 0);
  gl.useProgram(prog); cur = prog;
  ["tAlb", "tNrm", "tDir", "tOrm", "tLoft", "tOver", "tGroom"].forEach((n, i) => gl.uniform1i(U(n), i));

  const textures = [0, 1, 2, 3, 4, 5, 6].map(() => gl.createTexture());
  let hasOver = false, groomMax = 0, lastMats = null;
  const meshes = {};
  const view = { shape: "cloth", yaw: -0.5, pitch: 0.25, dist: 4.2, lightAz: 2.3, lightEl: 0.75, repeat: 2, mode: "3d", ready: false };

  function mesh(kind) {
    if (meshes[kind]) return meshes[kind];
    const m = buildMesh(kind);
    const buf = (data, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
    meshes[kind] = { P: buf(m.P), N: buf(m.N), T: buf(m.T), B: buf(m.B), UV: buf(m.UV), G: buf(m.G), I: buf(m.I, gl.ELEMENT_ARRAY_BUFFER), count: m.I.length, aspect: m.aspect, cpu: m };
    return meshes[kind];
  }

  // The maps and grooming on the CPU, for growing the edge strands.
  let cpuMaps = null, groomCPU = null, hair = null, hairKey = "", hairIds = 0;
  function setMaps(maps) {
    cpuMaps = maps.furView ? { n: maps.n, alb: maps.alb, fv: maps.furView } : null;
    hairKey = "";
    view.furLen = maps.loft ? maps.furLen || 0 : 0;
    view.furCrimp = maps.loft ? maps.furCrimp || 0 : 0;
    [maps.alb, maps.nrm, maps.dir, maps.orm, maps.furView || maps.loft || maps.orm].forEach((data, i) => {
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

  // Sets the camera, model and mapping uniforms and attributes on the current program.
  function setup(w, h) {
    const flat = view.mode === "lit";
    const decal = !flat && view.decal && view.shape === "rug";
    const wv = (view.rugWave || 0).toFixed(2), cu = (view.rugCurl || 0).toFixed(2);
    const rectKind = decal && view.rugRatio ? `rect:${view.rugRatio.toFixed(3)}:${(view.rugFringe || 0).toFixed(3)}:${wv}:${cu}` : null;
    const m = mesh(flat ? "plane" : rectKind || (decal ? (+wv > 0 ? `rugDecal:${wv}` : "rugDecal") : view.shape));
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
    lastMats = { proj, vw, model, cam };
    // A decal rug maps the rug (rugSize of the texture across) onto the model, centred.
    const rep = decal ? (view.rugSize || 1) : view.repeat;
    gl.uniform2f(U("uRep"), rep * m.aspect[0], rep * m.aspect[1]);
    gl.uniform2f(U("uOff"), decal ? 0.5 : 0, decal ? 0.5 : 0);
    gl.uniform3fv(U("uL"), lightDir());
    gl.uniform3fv(U("uCam"), cam);
    gl.uniform1f(U("uOrtho"), flat ? 1 : 0);
    gl.uniform1f(U("uExposure"), 1.0);
    const attr = (name, b, size) => {
      const loc = gl.getAttribLocation(cur, name);
      if (loc < 0) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    attr("aP", m.P, 3); attr("aN", m.N, 3); attr("aT", m.T, 3); attr("aB", m.B, 3); attr("aUV", m.UV, 2); attr("aG", m.G, 2);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.I);
    return { m, flat, rep, off: decal ? 0.5 : 0 };
  }

  // Strands rooted at random over the model (by area), each taking the colour, the way the coat
  // lies and the painted length and density at its root. Rebuilt when any of them changes.
  function growHair(m, fur, rep, off) {
    const c = m.cpu, M = cpuMaps, n = M.n, { P, N, T, B, UV, G, I } = c;
    const tri = I.length / 3, cum = new Float32Array(tri);
    let total = 0;
    for (let t = 0; t < tri; t++) {
      const a = I[3 * t] * 3, b = I[3 * t + 1] * 3, d = I[3 * t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
      total += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      cum[t] = total;
    }
    const crimp = view.furCrimp || 0, SEG = crimp ? 28 : 4, COUNT = Math.min(crimp ? 30000 : 70000, Math.round(total * (crimp ? 4000 : 9000)));
    const out = new Float32Array(COUNT * SEG * 2 * 10);
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    let o = 0;
    const fr = (x) => x - Math.floor(x);
    for (let k = 0; k < COUNT * 3 && o < out.length; k++) {
      const r = rnd() * total;
      let lo = 0, hi = tri - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
      let b1 = rnd(), b2 = rnd();
      if (b1 + b2 > 1) { b1 = 1 - b1; b2 = 1 - b2; }
      const b0 = 1 - b1 - b2, ia = I[3 * lo], ib = I[3 * lo + 1], ic = I[3 * lo + 2];
      const at = (A, i, w) => A[ia * w + i] * b0 + A[ib * w + i] * b1 + A[ic * w + i] * b2;
      const u = fr(at(UV, 0, 2) * rep + off), v = fr(at(UV, 1, 2) * rep + off);
      const px = Math.min(n - 1, Math.floor(u * n)) + Math.min(n - 1, Math.floor(v * n)) * n;
      const loft = M.fv[px * 4] / 255;
      if (loft < 0.15) continue; // between strands: undercoat
      let glen = 1;
      if (groomCPU) {
        const S = groomCPU.S, gi = (Math.min(S - 1, Math.floor(at(G, 1, 2) * S)) * S + Math.min(S - 1, Math.floor(at(G, 0, 2) * S))) * 4;
        glen = (groomCPU.d[gi] / 255) * 2;
        if (M.fv[px * 4 + 1] / 255 > groomCPU.d[gi + 1] / 255 + 0.002) continue;
      }
      if (glen < 0.15) continue;
      const nx0 = at(N, 0, 3), ny0 = at(N, 1, 3), nz0 = at(N, 2, 3), nl = Math.hypot(nx0, ny0, nz0) || 1;
      const nx = nx0 / nl, ny = ny0 / nl, nz = nz0 / nl;
      const ang = (M.fv[px * 4 + 2] / 255 - 0.5) * 2 * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang);
      let lx = at(T, 0, 3) * ca + at(B, 0, 3) * sa, ly = at(T, 1, 3) * ca + at(B, 1, 3) * sa, lz = at(T, 2, 3) * ca + at(B, 2, 3) * sa;
      const dn = lx * nx + ly * ny + lz * nz;
      lx -= dn * nx; ly -= dn * ny; lz -= dn * nz;
      const ll = Math.hypot(lx, ly, lz) || 1;
      lx /= ll; ly /= ll; lz /= ll;
      // Lying the way the coat on the body lies: each strand lifts off its root to about the shells'
      // height, then arcs over along the lie, as long as the strands drawn in the texture (a few
      // times the pile height), so the outline continues the body's coat. Each a bit different.
      const h = fur * glen * (0.7 + 0.6 * loft) * (0.8 + 0.5 * rnd()), up = 0.9 + 0.5 * rnd(), lean = 1.8 + 1.4 * rnd();
      const wob = (rnd() - 0.5) * 0.5, sx = ny * lz - nz * ly, sy = nz * lx - nx * lz, sz = nx * ly - ny * lx;
      const ci = px * 4, cr = M.alb[ci] / 255, cg = M.alb[ci + 1] / 255, cb = M.alb[ci + 2] / 255;
      const rx = at(P, 0, 3), ry = at(P, 1, 3), rz = at(P, 2, 3);
      // Curly locks: the same crimp as in the texture, as a loose helix round the strand's path.
      const cw = Math.min(3.5, crimp * 0.6) * (0.7 + 0.6 * rnd()), cph = rnd() * 6.283, ca2 = crimp ? (h * lean * 0.12) / Math.max(1, cw) : 0;
      const pt = (t) => {
        let a = h * up * t * (1.6 - 0.8 * t), l = h * lean * Math.pow(t, 1.3), w = h * wob * t * t;
        if (crimp) { const p = 6.283 * cw * t + cph, e = Math.min(1, t * 4); w += ca2 * Math.sin(p) * e; a += ca2 * Math.cos(p) * e; }
        return [rx + nx * a + lx * l + sx * w, ry + ny * a + ly * l + sy * w, rz + nz * a + lz * l + sz * w];
      };
      for (let q = 0; q < SEG; q++) {
        for (const t of [q / SEG, (q + 1) / SEG]) {
          const p = pt(t);
          out[o++] = p[0]; out[o++] = p[1]; out[o++] = p[2];
          out[o++] = nx; out[o++] = ny; out[o++] = nz;
          out[o++] = cr; out[o++] = cg; out[o++] = cb; out[o++] = t;
        }
      }
    }
    if (!hair) hair = { buf: gl.createBuffer() };
    gl.bindBuffer(gl.ARRAY_BUFFER, hair.buf);
    gl.bufferData(gl.ARRAY_BUFFER, out.subarray(0, o), gl.STATIC_DRAW);
    hair.count = o / 10;
  }

  function drawHair(m, fur, rep, off, proj) {
    if (!cpuMaps || !m.cpu || view.hair === false) return;
    m.hairId = m.hairId || ++hairIds;
    const key = [m.hairId, fur.toFixed(5), rep, off].join(":");
    if (key !== hairKey) { growHair(m, fur, rep, off); hairKey = key; }
    if (!hair || !hair.count) return;
    gl.useProgram(hairProg);
    const H = (nm) => gl.getUniformLocation(hairProg, nm);
    gl.uniformMatrix4fv(H("uProj"), false, proj.proj);
    gl.uniformMatrix4fv(H("uView"), false, proj.vw);
    gl.uniformMatrix4fv(H("uModel"), false, proj.model);
    gl.uniform3fv(H("uCam"), proj.cam);
    gl.uniform3fv(H("uL"), lightDir());
    gl.bindBuffer(gl.ARRAY_BUFFER, hair.buf);
    const used = [];
    for (const [nm, size, offs] of [["aP", 3, 0], ["aN", 3, 12], ["aC", 4, 24]]) {
      const loc = gl.getAttribLocation(hairProg, nm);
      if (loc < 0) continue;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 40, offs);
      used.push(loc);
    }
    gl.depthMask(false);
    gl.drawArrays(gl.LINES, 0, hair.count);
    gl.depthMask(true);
    gl.useProgram(prog); cur = prog;
  }

  function render() {
    const w = canvas.width, h = canvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    if (view.backdrop === "light") gl.clearColor(0.86, 0.84, 0.8, 1);
    else gl.clearColor(0.06, 0.063, 0.071, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!view.ready) return;
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(prog); cur = prog;
    let { m, flat, rep, off } = setup(w, h);
    if (!flat && view.floor && view.decal && view.shape === "rug") {
      drawFloor(lastMats);
      ({ m, flat, rep, off } = setup(w, h)); // the rug's own attributes again
    }
    const useHi = hasHi && !view.brush;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, useHi ? hiTex : textures[5]);
    gl.uniform1f(U("uOver"), useHi || (hasOver && view.brush && !flat) ? 1 : 0);
    // Fur: the strand length on the model is the length on the tile times the tile's size there
    // (the models are about 2.2 across).
    const fur = flat ? 0 : Math.min(0.14, (view.furLen || 0) * 2.2 / Math.max(0.25, rep * (m.aspect[0] + m.aspect[1]) / 2));
    gl.uniform1f(U("uFurLen"), fur);
    const gm = groomMax && !flat && fur > 0 ? groomMax : 0;
    gl.uniform1f(U("uGroom"), gm ? 1 : 0);
    gl.uniform1f(U("uGMax"), gm ? Math.max(1, gm) : 1);
    gl.uniform1f(U("uShell"), 0);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    if (fur > 0) {
      const SHELLS = Math.round(16 * (gm ? Math.max(1, gm) : 1));
      for (let k = 1; k <= SHELLS; k++) {
        gl.uniform1f(U("uShell"), k / SHELLS);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
      }
      drawHair(m, fur, rep, off, lastMats);
    }
  }

  // The texture coordinate (0..1, one tile) under a client point, or null off the model.
  let fbo = null, fboTex = null, fboDepth = null, fboW = 0, fboH = 0;
  function pick(clientX, clientY, layout = false) {
    if (!view.ready) return null;
    const r = canvas.getBoundingClientRect(), w = canvas.width, h = canvas.height;
    const x = Math.floor(((clientX - r.left) / r.width) * w), y = h - 1 - Math.floor(((clientY - r.top) / r.height) * h);
    if (x < 0 || y < 0 || x >= w || y >= h) return null;
    if (!fbo || fboW !== w || fboH !== h) {
      fbo = fbo || gl.createFramebuffer(); fboTex = fboTex || gl.createTexture(); fboDepth = fboDepth || gl.createRenderbuffer();
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, fboTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER, fboDepth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, fboDepth);
      fboW = w; fboH = h;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(pickProg); cur = pickProg;
    const { m } = setup(w, h);
    gl.uniform1f(U("uShell"), 0); gl.uniform1f(U("uFurLen"), 0); gl.uniform1f(U("uGMax"), 1);
    gl.uniform1f(U("uPickG"), layout ? 1 : 0);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    const px = new Uint8Array(4);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(prog); cur = prog;
    if (px[3] < 128) return null;
    return [(px[0] * 256 + px[1]) / 65535, (px[2] * 128 + (px[3] - 128)) / 32767];
  }

  // Grooming painted on the model's paint layout (R length, G density); max is the longest
  // length painted (1 = as made). Null clears it.
  function setGroom(src, max) {
    groomMax = src ? max : 0;
    groomCPU = src ? { S: src.width, d: src.getContext("2d").getImageData(0, 0, src.width, src.height).data } : null;
    hairKey = "";
    if (!src) return;
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, textures[6]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  // The direction strokes drawn on one tile (a canvas), laid over the model; null removes them.
  // The part of a rug under the pointer, drawn over the rug's own texture (Lit and 3D). It shares
  // the brush's texture slot, so it only shows while the brush is off.
  let hiTex = null, hasHi = false;
  function setHighlight(src) {
    hasHi = !!src;
    if (!src) return;
    hiTex = hiTex || gl.createTexture();
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, hiTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  }
  function setOverlay(src) {
    hasOver = !!src;
    if (!src) return;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, textures[5]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  }

  // Drag turns the model; Shift-drag (or any drag in the flat view) moves the light.
  // With the direction brush on in 3D, a plain left drag paints, so Alt-drag or right-drag turns it.
  canvas.addEventListener("contextmenu", (e) => { if (view.brush) e.preventDefault(); });
  let last = null, lightDrag = false;
  canvas.addEventListener("pointerdown", (e) => {
    if (view.brush && e.button === 0 && !e.altKey) return; // the direction brush owns the pointer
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

  // Changing shape also moves the camera to suit it (a rug is best seen from above).
  function setShape(s) {
    if (!SHAPES[s]) s = "cloth";
    view.shape = s;
    Object.assign(view, SHAPES[s].cam || DEFAULT_CAM);
  }

  return { view, setMaps, render, setShape, pick, setOverlay, setHighlight, setGroom, gl };
}
