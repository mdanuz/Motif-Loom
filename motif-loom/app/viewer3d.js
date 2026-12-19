// Lit material preview: a flat tiled view and a 3D view on cloth, a sphere, a folded blanket
// or a round rug.
// Shading is GGX for the surface plus a Kajiya-Kay highlight across each thread, which is
// what makes silk and metal thread read differently from paint.

import { buildFringe, buildBinding, STRIDE, VS_DEPTH, FS_DEPTH, SHADOW_GLSL, ROOM_GLSL, VS_YARN, FS_YARN, VS_FUZZ, FS_FUZZ } from "./fringe3d.js";

export const VS = `
attribute vec3 aP; attribute vec3 aN; attribute vec3 aT; attribute vec3 aB; attribute vec2 aUV; attribute vec2 aG; attribute vec2 aRaw;
uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel; uniform vec2 uRep; uniform vec2 uOff;
uniform float uShell; uniform float uFurLen; uniform float uGMax; uniform float uRelief;
varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec3 vB; varying vec2 vUV; varying vec2 vG; varying vec2 vRaw;
void main() {
  // Fur shells: copies of the surface pushed out along the normal, one per strand height. With
  // length painted longer somewhere, the shells reach that far (uGMax times the coat).
  // 3D threads on a rug: the same, but up to the pile's height, on the faces that look up only,
  // and ending where the bound edge begins to roll over. There the picture is squeezed (aUV
  // drifts from aRaw); pile carried on round the edge stood out past it in streaks and buried
  // the binding.
  float onTop = smoothstep(0.3, 0.9, aN.y) * (1.0 - smoothstep(0.0012, 0.0024, length(aRaw - aUV)));
  vec3 p = aP + aN * uShell * (uFurLen * uGMax + uRelief * onTop), n = aN, t = aT, b = aB;
  /*BEND*/ // the showroom hangs the rug here (showroom3d.js)
  vec4 w = uModel * vec4(p, 1.0);
  mat3 m = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz);
  vP = w.xyz; vN = m * n; vT = m * t; vB = m * b; vUV = aUV * uRep + uOff; vG = aG; vRaw = aRaw * uRep + uOff;
  gl_Position = uProj * uView * w;
}`;

export const FS = `
precision highp float;
uniform sampler2D tAlb; uniform sampler2D tNrm; uniform sampler2D tDir; uniform sampler2D tOrm;
uniform vec3 uL; uniform vec3 uCam; uniform float uOrtho; uniform float uExposure;
uniform sampler2D tLoft; uniform float uShell; uniform float uFurLen;
uniform sampler2D tOver; uniform float uOver;
uniform sampler2D tGroom; uniform float uGroom; uniform float uGMax; uniform float uDecal;
uniform float uRelief; uniform vec2 uTuft; uniform float uTuftPx; uniform float uRoom; uniform float uPicCm; uniform mat4 uModel;
varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec3 vB; varying vec2 vUV; varying vec2 vG; varying vec2 vRaw;
const float PI = 3.14159265;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
${ROOM_GLSL}
// A steadier hash than h1 for the thousands of fibres across a rug.
float h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// How the pile leans at knot g, over its height: along the rug, neighbours leaning together.
vec2 leanAt(vec2 g) { return vec2(0.8, 0.12) + 1.1 * (vec2(vn(g * 0.21), vn(g * 0.21 + 41.0)) - 0.5); }
// The knot nearest g (none sits quite on the grid): its cell, and how far g is from it.
vec4 knotAt(vec2 g) {
  vec2 c0 = floor(g - 0.5), bc = c0, bo = vec2(0.0); float bd = 9.0;
  for (int i = 0; i < 4; i++) {
    vec2 c = c0 + vec2(mod(float(i), 2.0), floor(float(i) * 0.5));
    vec2 o = g - c - 0.5 - (vec2(h3(c), h3(c + 31.7)) - 0.5) * 0.55;
    float d = dot(o, o);
    if (d < bd) { bd = d; bc = c; bo = o; }
  }
  return vec4(bc, bo);
}
float domeAt(vec4 k) { return 0.4 * smoothstep(0.12, 0.75, length(k.zw)) + 0.13 * h3(k.xy + 5.1); }
// Which way the pile has been stroked, -1..1: broad brushed sweeps, and a few faint steps where
// someone walked across. cm: the place on the rug in centimetres from its middle.
float stroked(vec2 cm) {
  float a = vn(cm * vec2(0.011, 0.034) + 3.7), b = vn(cm * vec2(0.05, 0.021) + 19.0);
  float s = smoothstep(0.42, 0.62, a) * 1.1 - 0.55 + (b - 0.5) * 0.7;
  for (int i = 0; i < 4; i++) {
    float k = float(i), side = mod(k, 2.0) * 2.0 - 1.0;
    vec2 q = cm - vec2(-52.0 + k * 33.0, 14.0 + k * 3.0 + side * 9.0);
    q = vec2(q.x * 0.98 + q.y * 0.17, q.y * 0.98 - q.x * 0.17);
    s -= 0.55 * smoothstep(1.15, 0.75, length(q / vec2(13.5, 4.6 + 0.12 * q.x)));
  }
  return clamp(s, -1.0, 1.0);
}
void main() {
  // 3D threads on cut pile: every knot of the rug (uTuft of them across the picture) is a tuft of
  // its own, in one colour, leaning along the rug, with a round top that splits into fibres; where
  // two tufts meet their fibres mix. Seen from too far off to make out a tuft, the plain relief
  // takes over.
  vec2 uv = vUV, tf = vec2(0.0); float tw = 0.0, tcut = 0.0, tfib = 0.0, fine = 0.0; vec2 g = vec2(0.0), c = vec2(0.0), tmf = vec2(0.0);
  if (uRelief > 0.0 && uTuft.x > 0.0) {
    tw = smoothstep(2.2, 5.5, uTuftPx / length(uCam - vP));
    float px = uTuftPx / length(uCam - vP);
    fine = smoothstep(9.0, 22.0, px);
    vec2 g0 = vRaw * uTuft; // vRaw: the picture, not squeezed at the rug's edge
    g = g0 + leanAt(g0) * uShell;
    // Fibres, about eight across a tuft, each with its own length and a little astray.
    vec2 mg = vec2(g.x * 0.82 - g.y * 0.57, g.x * 0.57 + g.y * 0.82) * 8.0, mi = floor(mg), mf = fract(mg) - 0.5;
    float f1 = h3(mi), f2 = h3(mi + 17.3);
    vec4 kn = knotAt(g + (vec2(f1, f2) - 0.5) * 0.42 * max(fine, 0.35));
    c = kn.xy; tf = kn.zw;
    tfib = mix(vn(tf * 7.0 + c * 17.0), f2, fine) - 0.5;
    tcut = domeAt(kn) + 0.24 * mix(0.5, f1, fine) + 0.5 * dot(mf, mf) * fine;
    tmf = vec2(mf.x * 0.82 + mf.y * 0.57, mf.y * 0.82 - mf.x * 0.57) * fine;
    if (tw > 0.0) uv = mix(vUV, vUV - vRaw + (c + 0.5) / uTuft, step(0.5, tw + (h1(gl_FragCoord.xy) - 0.5) * 0.98));
  }
  // Grooming painted on the model: R the length (0.5 = as made, up to twice), G the density
  // (the share of strands kept). Short or thinned fur also blurs the strands drawn in the
  // texture, so it reads as a low, velvety pile rather than the same strands cut off.
  vec2 gr = uGroom > 0.5 ? texture2D(tGroom, vG).rg : vec2(0.5, 1.0);
  float glen = gr.r * 2.0, gbias = clamp(max((1.0 - glen) * 2.0, (1.0 - gr.g) * 1.5), 0.0, 2.0);
  // Fur reads a touch blurred: real hairs are finer than the texture's pixels.
  float fb = uFurLen > 0.0 ? 0.6 : 0.0;
  if (tw > 0.0) gbias = -16.0 * step(0.5, tw); // snapped to the knot: no blurred levels at its sides
  vec4 base = texture2D(tAlb, uv, gbias + fb);
  // A rug laid as one picture: at grazing angles the edge reads blurred levels that average in
  // the clear canvas past the rug, which darkened it and cut it away in steps. Its colour is
  // un-averaged from the clear (the rug itself is opaque) and the cut uses the sharp level.
  if (uDecal > 0.5) { base.rgb /= max(base.a, 0.02); base.a = texture2D(tAlb, uv, -16.0).a; }
  // Lace: holes are cut out. Clear holes write no depth, so the far side of the model
  // shows through them; thread edges blend.
  if (base.a < 0.08) discard;
  // A shell keeps only the strands that reach its height, and fades them out near their tips,
  // so the coat ends softly instead of in a hard cut.
  float furA = 1.0, sh = uShell;
  if (uShell > 0.0 && uRelief <= 0.0) {
    vec2 lo = texture2D(tLoft, vUV).rg;
    float lf = lo.r, ht = uShell * uGMax;
    if (lo.g > gr.g + 0.002) discard;
    float top = lf * glen;
    if (top < ht) discard;
    furA = clamp((top - ht) * 5.0 / max(glen, 0.2), 0.0, 1.0);
    sh = clamp(ht / max(glen, 1e-3), 0.0, 1.0);
  }
  // 3D threads: a layer keeps only the pile that reaches its height (tLoft holds the surface
  // height here), so tufts, carving and the binding stand up and hide what is behind them. Deep
  // in the pile is darker. (The fringe is real yarn then: see fringe3d.js.)
  float deep = 1.0;
  if (uRelief > 0.0 && uShell > 0.0) {
    float hr = texture2D(tLoft, uv).r * (1.0 - tcut * tw);
    if (hr < uShell) discard;
    deep = mix(0.42, 1.0, pow(clamp(uShell / max(hr, 1e-3), 0.0, 1.0), 1.3));
  }
  if (tw > 0.5) {
    // A knot is one dyed yarn, never a blend: where its middle falls on the soft line between two
    // colours it takes the nearer one.
    vec2 e = 0.55 / uTuft;
    vec4 a0 = texture2D(tAlb, uv - vec2(e.x, 0.0), -16.0), a1 = texture2D(tAlb, uv + vec2(e.x, 0.0), -16.0);
    vec4 b0 = texture2D(tAlb, uv - vec2(0.0, e.y), -16.0), b1 = texture2D(tAlb, uv + vec2(0.0, e.y), -16.0);
    if (distance(b0.rgb, b1.rgb) > distance(a0.rgb, a1.rgb)) { a0 = b0; a1 = b1; }
    if (distance(a0.rgb, a1.rgb) > 0.12 && min(a0.a, a1.a) > 0.95)
      base.rgb = distance(base.rgb, a0.rgb) < distance(base.rgb, a1.rgb) ? a0.rgb : a1.rgb;
  }
  if (tw > 0.0) {
    if (uShell <= 0.0) deep = mix(1.0, 0.3, tw);
    base.rgb *= 1.0 + tw * (0.1 * (h3(c + 3.3) - 0.5) + 0.17 * tfib);
  }
  vec3 alb = pow(base.rgb, vec3(2.2));
  // Light deep in the pile has come through dyed wool: shade there is richer, not greyer.
  if (tw > 0.0) alb = mix(alb * alb / max(max(alb.r, alb.g), max(alb.b, 0.02)), alb, mix(1.0, 0.35 + 0.65 * deep, tw));
  vec3 nt = texture2D(tNrm, uv, gbias + fb * 1.5).xyz * 2.0 - 1.0;
  nt.xy = nt.xy * (1.0 - 0.4 * tw) + tw * (tf * 0.8 + tmf * 0.9);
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
  // 3D threads: the room's light (fringe3d.js), and the pile's own play of light.
  if (uRoom > 0.5) {
    vec3 up = normalize(uModel[1].xyz);
    float sun = 1.0, nap = 0.0;
    if (uTuft.x > 0.0) {
      // Wool looks pale when the pile leans away from the eye (the sides of the fibres show) and
      // deep when it leans towards it (their cut ends do), so a rug changes as it turns. Where the
      // pile has been stroked the other way, so does its shade.
      vec2 cm = (vRaw - 0.5) * uPicCm;
      nap = dot(V, T) * 0.8 + dot(L, T) * 0.25;
      nap = nap * (0.75 + 0.45 * stroked(cm)) + 0.24 * stroked(cm) * (0.4 + 0.6 * (1.0 - flatV));
      if (uShell > 0.0 && tw > 0.0) {
        // Tufts shade the ones behind them, seen from the window.
        vec2 lt = vec2(dot(L, T), dot(L, B)); float lu = max(dot(L, Ng), 0.15), ll = max(length(lt), 1e-3);
        float rise = lu / ll / max(0.6 * uTuft.x / uPicCm, 0.3), o = 0.0;
        for (int i = 0; i < 2; i++) {
          float t = 0.4 + 0.55 * float(i);
          vec2 q = g + lt / ll * t;
          float top = texture2D(tLoft, vRaw + lt / ll * t / uTuft).r * (1.0 - domeAt(knotAt(q)));
          o = max(o, smoothstep(0.02, 0.4, top - uShell - t * rise));
        }
        sun *= 1.0 - 0.7 * o * tw;
      }
    }
    vec3 key = KEY * pool(vP, up, L) * sun;
    direct *= key * 0.92;
    amb = alb * (1.0 - metal) * roomFill(N, up, L) * mix(0.8, 1.0, sun);
    float k = 1.0 + 0.42 * nap;
    direct *= k; amb *= mix(1.0, k, 0.7);
    // The pale side also loses a little colour to the light off the fibres.
    direct += vec3(0.045, 0.043, 0.04) * key * max(nap, 0.0) * cloth;
  }
  vec3 R = reflect(-V, N);
  // A simple studio environment: dark floor, bright soft box above and in front.
  vec3 env = mix(vec3(0.06, 0.055, 0.05), vec3(0.75, 0.72, 0.66), smoothstep(-0.4, 0.9, R.y * 0.75 + R.z * 0.45));
  vec3 refl = env * F0 * (1.0 - rough * 0.6) * (0.35 + 0.95 * metal) * (1.0 - 0.6 * cloth);
  vec3 col = (direct + (amb + refl) * ao) * uExposure;
  col = mix(col, col * ao, 0.5) * deep;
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
uniform sampler2D tFoot; uniform float uFoot; uniform float uFootR;
${SHADOW_GLSL}${ROOM_GLSL}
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
  vec3 light = vec3(lit);
  // 3D threads: the fringe and the rug cast true shadows, and the floor is dim close round each
  // tassel (tFoot, the fringe from above).
  if (uFoot > 0.0) {
    float sun = lightSoft(vL, 0.0012), o = 0.0;
    for (int i = 0; i < 16; i++) {
      float f = (float(i) + 0.5) / 16.0, a = float(i) * 2.39996;
      o += texture2D(tFoot, (p + vec2(cos(a), sin(a)) * sqrt(f) * uFootR) / (2.0 * uFoot) + 0.5).r;
    }
    shade *= 1.0 - 0.5 * smoothstep(0.0, 1.0, o / 16.0);
    float pl = pool(vW, N, L);
    light = KEY * 0.86 * max(dot(N, L), 0.0) * pl * sun + roomFill(N, N, L) * 1.05;
    spec *= sun * pl;
    // The window itself, blurred by the floor's finish, lies across it towards the light.
    vec3 R = reflect(-V, N), wd = normalize(L - N * dot(N, L) + N * 0.55);
    float glow = smoothstep(mix(0.55, 0.9, uPolish * (1.0 - rough)), 1.0, dot(R, wd));
    spec += glow * (0.03 + 0.5 * pow(1.0 - max(dot(N, V), 0.0), 4.0)) * (1.0 - 0.7 * rough) * (0.4 + uPolish) * mix(0.6, 1.0, sun);
  }
  vec3 col = (base * light + spec) * shade;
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
// The parts moved in plan by W2 (the hand-made outline). New parts, so each part's own texture
// mapping, which reads the unmoved shape, is not moved twice.
const warpedParts = (parts, W2) => parts.map((part) => ({ ...part, f: (u, v) => { const p = part.f(u, v), q = W2(p[0], p[2]); return [q[0], p[1], q[1]]; } }));

// A round rug: flat top with a rounded edge (printed straight down from above), a rim and an
// underside. R is the drawn rug's outer radius; with a fringe (its share of R) the body ends
// short of it and the fringe lies flat on the floor round it, as on the rectangle.
function roundRug(R0, t, b, decal = false, wave = 0, warp = null, fringe = 0) {
  const R = R0 * (1 - fringe), k = (R - b) / (R - b + (Math.PI * b) / 2), c = [0, 0, 0];
  // The drawn rug's hand-made outline (not quite round), applied to the model and its mapping alike.
  const W2 = warp ? (x, z) => { const q = warp(x / R0, z / R0); return [q[0] * R0, q[1] * R0]; } : (x, z) => [x, z];
  // On a decal the rounded edge reads the texture only out to the middle of the drawn binding
  // band: past it the pile's ragged, shaded outline is clear or dark, and those holes showed the
  // rim underneath as a second, toothed disc.
  const E0 = R - 2 * b, E1 = R - 0.012, inR = (rho) => (rho <= E0 ? rho : E0 + (rho - E0) * ((E1 - E0) / (R - E0)));
  const planar = decal
    ? (p) => { const rho = Math.hypot(p[0], p[2]), s = rho > 1e-9 ? inR(rho) / rho : 1, q = W2(p[0] * s, p[2] * s); return [q[0] / (2 * R0), q[1] / (2 * R0)]; }
    : (p) => [p[0] / TILE, p[2] / TILE];
  const top = {
    seg: [80, 260], c, relief: 1,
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
  if (decal) { const tf = top.f; top.raw = (u, v) => { const p = tf(u, v), q = W2(p[0], p[2]); return [q[0] / (2 * R0), q[1] / (2 * R0)]; }; }
  // The edge below the top's rounding: the bound edge rolls on round and under (a real rug's
  // binding wraps a cord), down to the underside. With b = t/2 the whole edge is one half-round.
  const rim = {
    seg: [260, 8], c,
    f: (u, v) => {
      const th = -u * TAU, a = (v * Math.PI) / 2, rho = R - b + b * Math.cos(a), y = t / 2 - b - b * Math.sin(a) - Math.max(0, t - 2 * b) * v;
      return [rho * Math.cos(th), y, rho * Math.sin(th)];
    },
    // On a decal the edge takes the colour just inside the rug's drawn edge (its binding), folded
    // back under, so it reads as wrapped yarn rather than one texel stretched down the side.
    uv: decal
      ? (u, v) => { const r = E1 - v * 0.004, q = W2(Math.cos(-u * TAU) * r, Math.sin(-u * TAU) * r); return [q[0] / (2 * R0), q[1] / (2 * R0)]; }
      : (u, v) => [(u * TAU * R) / TILE, (b + (v * Math.PI * b) / 2) / TILE],
  };
  const bottom = {
    seg: [72, 200], c,
    f: (u, v) => { const rho = (0.003 + 0.997 * u) * (R - b), th = v * TAU; return [rho * Math.cos(th), -t / 2, rho * Math.sin(th)]; },
  };
  bottom.uv = (u, v) => planar(bottom.f(u, v));
  const parts = [top, rim, bottom];
  if (decal && fringe > 0) {
    // The fringe: a flat ring on the floor from under the body out to the drawn rug's edge,
    // mapped straight (the threads are cut out of it by the picture's clear between them).
    const fr = {
      seg: [10, 360], c: [0, -1, 0], relief: 2,
      f: (u, v) => { const rho = R - b + u * (R0 - R + b), th = v * TAU; return [rho * Math.cos(th), -t / 2 + 0.004, rho * Math.sin(th)]; },
    };
    fr.uv = (u, v) => { const p = fr.f(u, v), q = W2(p[0], p[2]); return [q[0] / (2 * R0), q[1] / (2 * R0)]; };
    parts.push(fr);
  }
  // Lift every part the same way, so the rug keeps its thickness where it ripples.
  if (wave > 0) for (const part of parts) { const f0 = part.f, uv0 = part.uv; part.f = lifted(f0, 0, 0, wave, 0); if (uv0 === undefined) part.uv = (u, v) => planar(f0(u, v)); }
  return warp ? warpedParts(parts, W2) : parts;
}

// A rectangular rug for a rectangular-rug design: a soft slab (rounded top edge, a rim, an
// underside) the size of the rug's body, with the fringe lying flat beyond each short end. The
// whole texture maps once across it, centred, as for the round rug decal. Built per proportion.
function rectRug(A, ratio, fringe, t, b, wave = 0, curl = 0, warp = null) {
  const B = A * ratio, Ab = A - fringe * B, c = [0, 0, 0];
  // The drawn rug's hand-made outline (sides waving, one end wider, ends not square), applied to
  // the model and its mapping alike, so the model's edge is the drawn edge.
  const W2 = warp ? (x, z) => { const q = warp(x / Ab, z / B); return [q[0] * Ab, q[1] * B]; } : (x, z) => [x, z];
  const planar = (p) => { const q = W2(p[0], p[2]); return [q[0] / (2 * A), q[1] / (2 * A)]; };
  // Thickness falls away over the last b of the edge, on a quarter circle.
  const edgeY = (x, z) => {
    const d = Math.min(Ab - Math.abs(x), B - Math.abs(z));
    return d >= b ? t / 2 : t / 2 - (b - Math.sqrt(Math.max(0, b * b - (b - d) * (b - d))));
  };
  // Grid points crowd towards the edges, where the rounding is.
  // Kept a little linear so it never goes flat at the edge, and defined just past it: the mesh
  // builder samples there for normals, and a power of a negative number there gave NaN normals,
  // a dark broken seam all along the edge.
  const ease = (u) => { const w = 2 * u - 1, a = Math.min(1, Math.abs(w)); return 0.5 + 0.5 * (0.8 * Math.sign(w) * (1 - (1 - a) ** 1.6) + 0.2 * w); };
  const top = {
    seg: [260, Math.max(60, Math.round(260 * ratio))], c, relief: 1,
    f: (u, v) => { const x = (ease(u) - 0.5) * 2 * Ab, z = (ease(v) - 0.5) * 2 * B; return [x, edgeY(x, z), z]; },
  };
  // The rounded edge reads the texture only out to the middle of the drawn binding band, so the
  // rug's ragged, shaded outline never cuts holes in it or darkens it.
  const inE = (s, E) => { const a = Math.abs(s), e0 = E - 2 * b; return a <= e0 ? s : Math.sign(s) * (e0 + (a - e0) * ((E - 0.012 - e0) / (2 * b))); };
  top.uv = (u, v) => { const p = top.f(u, v); return planar([inE(p[0], Ab), 0, inE(p[2], B)]); };
  const flatTop = top.f;
  top.raw = (u, v) => planar(flatTop(u, v));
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
  // Below the top's rounding the bound edge rolls on round and under to the underside (with
  // b = t/2 the whole edge is one half-round, as a binding wrapped over a cord).
  const rolled = (u, v) => {
    const [x0, z0] = around(u), a = (v * Math.PI) / 2, dl = b * (1 - Math.cos(a));
    const x = Math.max(-(Ab - dl), Math.min(Ab - dl, x0)), z = Math.max(-(B - dl), Math.min(B - dl, z0));
    return [x, t / 2 - b - b * Math.sin(a) - Math.max(0, t - 2 * b) * v, z];
  };
  const rim = {
    seg: [400, 8], c,
    f: rolled,
    // The edge takes the colour just inside the rug's drawn edge (its binding), folded back under.
    uv: (u, v) => { const [x0, z0] = around(u), k = 0.004 * v, cl = (s, E) => Math.sign(s) * Math.min(Math.abs(s), E - 0.012 - k);
      return planar([cl(inE(x0, Ab), Ab), 0, cl(inE(z0, B), B)]); },
  };
  const bottom = {
    seg: [120, 24], c,
    f: (u, v) => [(u - 0.5) * 2 * (Ab - b), -t / 2, (v - 0.5) * 2 * (B - b)],
  };
  bottom.uv = (u, v) => planar(bottom.f(u, v));
  const parts = [top, rim, bottom];
  // Texture coordinates stay where they were flat; only the shape lifts.
  if (wave > 0 || curl > 0) for (const part of parts) { const f0 = part.f, uv0 = part.uv; part.uv = uv0; part.f = lifted(f0, Ab, B, wave, curl); }
  if (Ab < A - 1e-4) {
    for (const sg of [-1, 1]) {
      const fr = {
        seg: [8, 40], c: [sg * (Ab + A) / 2, -1, 0], relief: 2,
        f: (u, v) => [sg * (Ab + u * (A - Ab)), -t / 2 + 0.004, (v - 0.5) * 2 * B],
      };
      fr.uv = (u, v) => planar(fr.f(u, v));
      if (wave > 0 || curl > 0) { const f0 = fr.f; fr.f = (u, v) => { const p = f0(u, v); return [p[0], p[1] + rugLift(sg * Ab, p[2], Ab, B, wave, curl) * (1 - u), p[2]]; }; }
      parts.push(fr);
    }
  }
  return warp ? warpedParts(parts, W2) : parts;
}

export function buildMesh(kind, warp = null) {
  let S = warp ? null : SHAPES[kind];
  if (!S && kind.startsWith("rect:")) {
    const [, ratio, fringe, wave = 0, curl = 0] = kind.split(":").map(Number);
    S = { parts: rectRug(1.4, ratio, fringe, 0.022, 0.011, wave, curl, warp) };
  }
  if (!S && kind.startsWith("rugDecal")) {
    const [, wave = 0, fringe = 0] = kind.split(":").map(Number);
    S = { cam: SHAPES.rugDecal.cam, parts: roundRug(1.3, 0.022, 0.011, true, wave || 0, warp, fringe || 0) };
  }
  const e = 1e-4;
  const parts = S.parts || [{ seg: [S.seg, S.seg], f: S.f, uv: (u, v) => [u * S.aspect[0], v * S.aspect[1]] }];
  const P = [], Nn = [], Tn = [], Bn = [], UV = [], G = [], RW = [], I = [], ranges = [];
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
      P.push(...p); Tn.push(...(nrm(T) || [1, 0, 0])); Bn.push(...(nrm(B) || [0, 1, 0])); Nn.push(...N); UV.push(t0[0], t0[1]); RW.push(...(part.raw ? part.raw(u, v) : t0).slice(0, 2));
      G.push((gx + pad + u * (1 - 2 * pad)) / cells, (gy + pad + v * (1 - 2 * pad)) / cells);
    }
    const i0 = I.length;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
    }
    // Where each part's triangles are, and whether it takes 3D threads (1 pile, 2 fringe).
    ranges.push({ start: i0, count: I.length - i0, relief: part.relief || 0 });
  });
  return { RW: new Float32Array(RW), G: new Float32Array(G), P: new Float32Array(P), N: new Float32Array(Nn), T: new Float32Array(Tn), B: new Float32Array(Bn), UV: new Float32Array(UV), I: new Uint32Array(I), aspect: [1, 1], ranges };
}

// ---- Matrices (column-major) -----------------------------------------------------

export const mat = {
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

// The yarn of a rug as the view describes it: its fringe and its bound edge (fringe3d.js), each
// empty when it has none.
const FLOOR_Y = -0.0115;
export function rugYarn(view) {
  const rect = view.rugRatio > 0, wave = view.rugWave || 0, curl = rect ? view.rugCurl || 0 : 0;
  const R0 = 1.3, A = 1.4, B = rect ? A * view.rugRatio : R0, Ab = rect ? A - view.rugFringe * B : R0 * (1 - view.rugFringe);
  const W = view.rugWarp || ((x, z) => [x, z]);
  const end = (sg) => ({ len: 2 * B, at: (s) => { const q = W(sg, sg * (2 * s - 1)); return [q[0] * Ab, q[1] * B]; } });
  const ring = { len: 2 * Math.PI * Ab, at: (s) => { const a = s * 2 * Math.PI, q = W((Math.cos(a) * Ab) / R0, (Math.sin(a) * Ab) / R0); return [q[0] * R0, q[1] * R0]; } };
  const side = (sg) => ({ len: 2 * Ab, at: (s) => { const q = W(-sg * (2 * s - 1), sg); return [q[0] * Ab, q[1] * B]; } });
  const common = { closed: !rect, cm: (rect ? 2 * A : 2 * R0) / Math.max(30, view.rugCm || 190), floorY: FLOOR_Y,
    lift: (x, z) => rugLift(x, z, rect ? Ab : 0, rect ? B : 0, wave, curl), seed: Math.round((view.rugRatio || 1) * 97) };
  const none = { V: new Float32Array(0), I: new Uint32Array(0), F: new Float32Array(0), r: 0.0015, u: common.cm };
  const g = view.rugFringe ? buildFringe({ ...common, runs: rect ? [end(1), end(-1)] : [ring], L: rect ? A - Ab : R0 - Ab }) : none;
  const bd = view.edgeYarn ? buildBinding({ ...common, runs: rect ? [end(1), side(1), end(-1), side(-1)] : [ring], b: 0.011 }) : none;
  return { g, bd };
}

// ---- Viewer ----------------------------------------------------------------------

export function createViewer(canvas) {
  const gl = canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  gl.getExtension("OES_element_index_uint");
  const depthTex = gl.getExtension("WEBGL_depth_texture");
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
    const Rr = 1.3 * (1 - (view.rugFringe || 0)); // a round rug's body, inside any fringe
    gl.uniform2f(F("uRug"), view.rugRatio ? A - (view.rugFringe || 0) * B : Rr, view.rugRatio ? B : Rr);
    // Metres per model unit, from the rug's real length (its longest side, in cm).
    gl.uniform1f(F("uMPU"), ((view.rugCm || 200) / 100) / (2 * (view.rugRatio ? Math.max(A, B) : 1.3)));
    gl.uniform1f(F("uRound"), view.rugRatio ? 0 : 1);
    shadowUniforms(F, true);
    gl.uniform3fv(F("uBack"), view.backdrop === "light" ? [0.86, 0.84, 0.8] : [0.06, 0.063, 0.071]);
    gl.bindBuffer(gl.ARRAY_BUFFER, floorBuf);
    const loc = gl.getAttribLocation(floorProg, "aP");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    // The floor sits a hair under the rug, and the rug's rolled edge meets it at a grazing angle:
    // pushed back in depth, it never fights the edge in stair steps.
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 8);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.disableVertexAttribArray(loc);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, keep6);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, keep7);
    gl.useProgram(prog); cur = prog;
  }
  // ---- 3D threads: the fringe as real yarn (fringe3d.js), and the shadows it needs ----
  const link2 = (vs, fs) => {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  };
  let yarn = null, shadow = null, foot = null, yarnProgs = null, shOn = false, shMat = null;
  // A texture to draw into, with depth.
  function target(n, nh = n) {
    const t = { n, w: n, h: nh, tex: gl.createTexture(), fb: gl.createFramebuffer(), rb: gl.createRenderbuffer() };
    gl.activeTexture(gl.TEXTURE7); const keep = gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, nh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, n, nh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.rb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, keep);
    return t;
  }
  const FOOT = 1.7;
  // The rug's bound edge and fringe as it is now, rebuilt only when its shape changes.
  function fringeNow() {
    if (!view.relief || !(view.rugFringe || view.edgeYarn) || !view.decal || view.shape !== "rug" || view.mode === "lit") return null;
    const wave = view.rugWave || 0, curl = view.rugRatio > 0 ? view.rugCurl || 0 : 0;
    const key = [view.rugRatio, view.rugFringe, wave, curl, view.rugCm, view.rugWarp ? view.rugWarpKey : "", !!view.edgeYarn].join(":");
    if (yarn?.key === key) return yarn;
    const { g, bd } = rugYarn(view);
    if (yarn) for (const b of [yarn.V, yarn.I, yarn.F, yarn.bV, yarn.bI]) gl.deleteBuffer(b);
    const buf = (d, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
    yarn = { key, V: buf(g.V), I: buf(g.I, gl.ELEMENT_ARRAY_BUFFER), F: buf(g.F), n: g.I.length, nf: g.F.length / 8, r: g.r, u: g.u, fresh: true,
      bV: buf(bd.V), bI: buf(bd.I, gl.ELEMENT_ARRAY_BUFFER), bn: bd.I.length, br: bd.r };
    if (!yarnProgs) yarnProgs = { depth: link2(VS_DEPTH, FS_DEPTH), yarn: link2(VS_YARN, FS_YARN), fuzz: link2(VS_FUZZ, FS_FUZZ) };
    return yarn;
  }
  const attrs = (p, b, stride, list) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    const used = [];
    for (const [nm, size, o] of list) {
      const loc = gl.getAttribLocation(p, nm);
      if (loc < 0) continue;
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, o); used.push(loc);
    }
    return () => used.forEach((l) => gl.disableVertexAttribArray(l));
  };
  // An upright box along a direction (the light's, or straight down), as a matrix onto -1..1.
  function look(d, half, deep) {
    const f = d, up = Math.abs(f[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
    const n3 = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); }, x3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const r = n3(x3(up, f)), u = x3(f, r);
    return new Float32Array([r[0] / half, u[0] / half, -f[0] / deep, 0, r[1] / half, u[1] / half, -f[1] / deep, 0, r[2] / half, u[2] / half, -f[2] / deep, 0, 0, 0, 0, 1]);
  }
  // Draws the light's view of the rug and its fringe, and (when the fringe is new) its footprint.
  function drawShadows(y, m, model) {
    const p = yarnProgs.depth, n = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    shadow = shadow || target(n); foot = foot || target(2048);
    const l = lightDir(), L = [0, 1, 2].map((c) => model[c * 4] * l[0] + model[c * 4 + 1] * l[1] + model[c * 4 + 2] * l[2]);
    shOn = L[1] > 0.08; shMat = look(L, 1.75, 2);
    gl.useProgram(p); gl.disable(gl.BLEND);
    const fill = (t, mtx, rug) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.n, t.n);
      gl.clearColor(...(rug ? [1, 1, 1, 1] : [0, 0, 0, 0])); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(gl.getUniformLocation(p, "uS"), false, mtx);
      let off = attrs(p, y.V, STRIDE * 4, [["aP", 3, 0]]);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, y.I); gl.drawElements(gl.TRIANGLES, y.n, gl.UNSIGNED_INT, 0); off();
      if (rug) {
        off = attrs(p, y.bV, STRIDE * 4, [["aP", 3, 0]]);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, y.bI); gl.drawElements(gl.TRIANGLES, y.bn, gl.UNSIGNED_INT, 0); off();
        off = attrs(p, m.P, 12, [["aP", 3, 0]]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.I);
        for (const r of m.ranges) if (r.relief !== 2) gl.drawElements(gl.TRIANGLES, r.count, gl.UNSIGNED_INT, r.start * 4);
        off();
      }
    };
    if (shOn) fill(shadow, shMat, true);
    // From above the depth colour's red is the height, never 0 under a yarn: the footprint.
    if (y.fresh) { fill(foot, new Float32Array([1 / FOOT, 0, 0, 0, 0, 0, 0, 0, 0, 1 / FOOT, 0, 0, 0, 0, 0.98, 1]), false); y.fresh = false; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, outFb); gl.enable(gl.BLEND);
  }
  // The shadow maps on units 4 and 5 for a program that reads them (its own textures go back
  // with restoreUnits).
  function shadowUniforms(F, floor) {
    const y = fringeNow();
    if (floor) gl.uniform1f(F("uFoot"), y ? FOOT : 0);
    gl.uniform1f(F("uShOn"), y && shOn ? 1 : 0);
    gl.uniform1i(F("tSh"), 4); if (floor) gl.uniform1i(F("tFoot"), 5);
    if (!y) return;
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, shadow.tex);
    if (floor) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, foot.tex); gl.uniform1f(F("uFootR"), 0.85 * y.u); }
    gl.uniformMatrix4fv(F("uS"), false, shMat); gl.uniform1f(F("uShT"), 1 / shadow.n);
  }
  function drawFringe(y, proj, h) {
    const lin = (c) => [1, 3, 5].map((o) => (parseInt(c.slice(o, o + 2), 16) / 255) ** 2.2), col = lin(view.fringeColour || "#e8e0d0");
    for (const [p, fuzz] of [[yarnProgs.yarn, false], [yarnProgs.fuzz, true]]) {
      gl.useProgram(p);
      const F = (nm) => gl.getUniformLocation(p, nm);
      gl.uniformMatrix4fv(F("uProj"), false, proj.proj); gl.uniformMatrix4fv(F("uView"), false, proj.vw); gl.uniformMatrix4fv(F("uModel"), false, proj.model);
      gl.uniform3fv(F("uL"), lightDir()); gl.uniform3fv(F("uCam"), proj.cam); gl.uniform3fv(F("uCol"), col);
      gl.uniform1f(F("uR"), y.r); gl.uniform1f(F("uPx"), (h * proj.proj[5]) / 2);
      let off;
      if (!fuzz) {
        shadowUniforms(F, false);
        off = attrs(p, y.V, STRIDE * 4, [["aP", 3, 0], ["aN", 3, 12], ["aT", 3, 24], ["aQ", 4, 36]]);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, y.I); gl.drawElements(gl.TRIANGLES, y.n, gl.UNSIGNED_INT, 0);
        if (y.bn) {
          gl.uniform3fv(F("uCol"), lin(view.edgeColour || "#333333")); gl.uniform1f(F("uR"), y.br);
          attrs(p, y.bV, STRIDE * 4, [["aP", 3, 0], ["aN", 3, 12], ["aT", 3, 24], ["aQ", 4, 36]]);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, y.bI); gl.drawElements(gl.TRIANGLES, y.bn, gl.UNSIGNED_INT, 0);
        }
      } else {
        off = attrs(p, y.F, 32, [["aP", 3, 0], ["aN", 3, 12], ["aQ", 2, 24]]);
        gl.depthMask(false); gl.drawArrays(gl.LINES, 0, y.nf); gl.depthMask(true);
      }
      off();
    }
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, textures[4]);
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

  const textures = [0, 1, 2, 3, 4, 5, 6, 7].map(() => gl.createTexture());
  let hasRelief = false;
  let hasOver = false, groomMax = 0, lastMats = null;
  const meshes = {};
  const view = { shape: "cloth", yaw: -0.5, pitch: 0.25, dist: 4.2, lightAz: 2.3, lightEl: 0.75, repeat: 2, mode: "3d", ready: false, panX: 0, panY: 0 };

  // A warped rug (its hand-made outline) is cached under its own key.
  function mesh(kind, warp = null, warpKey = "") {
    const key = warp ? `${kind}|${warpKey}` : kind;
    if (meshes[key]) return meshes[key];
    const m = buildMesh(kind, warp);
    const buf = (data, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
    meshes[key] = { P: buf(m.P), N: buf(m.N), T: buf(m.T), B: buf(m.B), UV: buf(m.UV), G: buf(m.G), RW: buf(m.RW), I: buf(m.I, gl.ELEMENT_ARRAY_BUFFER), count: m.I.length, aspect: m.aspect, ranges: m.ranges, cpu: m };
    return meshes[key];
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
    // The surface height for 3D threads, bound in the loft's place while the layers are drawn.
    hasRelief = !!maps.relief;
    if (hasRelief) {
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, textures[7]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, maps.n, maps.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(maps.relief.buffer));
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.bindTexture(gl.TEXTURE_2D, textures[4]);
    }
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
    const m = mesh(flat ? "plane" : rectKind || (decal ? (+wv > 0 || view.rugFringe ? `rugDecal:${wv}:${(view.rugFringe || 0).toFixed(3)}` : "rugDecal") : view.shape), decal ? view.rugWarp : null, view.rugWarpKey || "");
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
      vw = mat.trans(view.panX, view.panY, -view.dist);
      model = mat.mul(mat.rotX(view.pitch), mat.rotY(view.yaw));
      cam = [-view.panX, -view.panY, view.dist];
    }
    gl.uniformMatrix4fv(U("uProj"), false, proj);
    gl.uniformMatrix4fv(U("uView"), false, vw);
    gl.uniformMatrix4fv(U("uModel"), false, model);
    lastMats = { proj, vw, model, cam, width: 2 * (view.rugRatio ? 1.4 : 1.3) };
    // A decal rug maps the rug (rugSize of the texture across) onto the model, centred.
    const rep = decal ? (view.rugSize || 1) : view.repeat;
    gl.uniform2f(U("uRep"), rep * m.aspect[0], rep * m.aspect[1]);
    gl.uniform2f(U("uOff"), decal ? 0.5 : 0, decal ? 0.5 : 0);
    gl.uniform3fv(U("uL"), lightDir());
    gl.uniform3fv(U("uCam"), cam);
    gl.uniform1f(U("uOrtho"), flat ? 1 : 0);
    gl.uniform1f(U("uExposure"), 1.0);
    gl.uniform1f(U("uDecal"), decal ? 1 : 0);
    const attr = (name, b, size) => {
      const loc = gl.getAttribLocation(cur, name);
      if (loc < 0) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    attr("aP", m.P, 3); attr("aN", m.N, 3); attr("aT", m.T, 3); attr("aB", m.B, 3); attr("aUV", m.UV, 2); attr("aG", m.G, 2); attr("aRaw", m.RW, 2);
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

  // 3D threads are finer than the screen's pixels, so once the view has been still a moment it is
  // drawn again at twice the size and averaged down. Moving stays quick.
  let outFb = null, fineT = 0, fineBuf = null, blitProg = null, blitQuad = null;
  function render() {
    clearTimeout(fineT);
    draw(canvas.width, canvas.height);
    if (view.ready && view.relief && view.decal && view.shape === "rug" && view.mode !== "lit") fineT = setTimeout(renderFine, 160);
  }
  function renderFine() {
    const w = canvas.width * 2, h = canvas.height * 2;
    if (!depthTex || !w || !h || Math.max(w, h) > Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))) return;
    gl.activeTexture(gl.TEXTURE7); const keep = gl.getParameter(gl.TEXTURE_BINDING_2D);
    if (!fineBuf || fineBuf.w !== w || fineBuf.h !== h) {
      if (fineBuf) { gl.deleteTexture(fineBuf.tex); gl.deleteTexture(fineBuf.z); gl.deleteRenderbuffer(fineBuf.rb); gl.deleteFramebuffer(fineBuf.fb); }
      fineBuf = target(w, h);
      gl.bindTexture(gl.TEXTURE_2D, fineBuf.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      // The pile's layers are a fraction of a millimetre apart: they need the finer depth.
      const z = fineBuf.z = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, z);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fineBuf.fb);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, z, 0);
      fineBuf.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, keep);
    }
    if (!fineBuf.ok) return;
    if (!blitProg) {
      blitProg = link2("attribute vec2 aP; varying vec2 vU; void main() { vU = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }",
        "precision highp float; uniform sampler2D tF; varying vec2 vU; void main() { gl_FragColor = texture2D(tF, vU); }");
      blitQuad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, blitQuad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    }
    outFb = fineBuf.fb;
    try { draw(w, h); } finally { outFb = null; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(blitProg); gl.uniform1i(gl.getUniformLocation(blitProg, "tF"), 7);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, fineBuf.tex);
    const done = attrs(blitProg, blitQuad, 8, [["aP", 2, 0]]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); done();
    gl.bindTexture(gl.TEXTURE_2D, keep);
    gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.useProgram(prog); cur = prog;
  }
  function draw(w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, outFb);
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
    const fringe = flat ? null : fringeNow();
    if (fringe) {
      drawShadows(fringe, m, lastMats.model);
      gl.viewport(0, 0, w, h);
      if (!view.floor) ({ m, flat, rep, off } = setup((gl.useProgram(prog), cur = prog, w), h));
    }
    if (!flat && view.floor && view.decal && view.shape === "rug") {
      drawFloor(lastMats);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, textures[4]);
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
    gl.uniform1f(U("uRoom"), 0); gl.uniform2f(U("uTuft"), 0, 0);
    const deep3 = !flat && view.relief && view.decal && view.shape === "rug" && hasRelief && m.ranges;
    const perCm = (view.rugRatio ? 2.8 : 2.6) / Math.max(30, view.rugCm || 190), tuft = deep3 && view.tufts;
    if (deep3) {
      gl.uniform1f(U("uRoom"), 1); gl.uniform1f(U("uPicCm"), lastMats.width / rep / perCm);
      gl.uniform2f(U("uTuft"), tuft ? tuft[0] : 0, tuft ? tuft[1] : 0);
      // Pixels across one tuft, a unit away from the eye.
      gl.uniform1f(U("uTuftPx"), tuft ? ((canvas.height * lastMats.proj[5]) / 2) * (lastMats.width / rep / tuft[0]) : 0);
      // Real yarn takes the place of the drawn fringe.
      for (const r of m.ranges) {
        if (fringe && r.relief === 2) continue;
        gl.uniform1f(U("uRelief"), tuft && r.relief === 1 ? 0.6 * perCm : 0);
        gl.drawElements(gl.TRIANGLES, r.count, gl.UNSIGNED_INT, r.start * 4);
      }
      gl.uniform1f(U("uRelief"), 0);
    } else gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    if (fur > 0) {
      const SHELLS = Math.round(16 * (gm ? Math.max(1, gm) : 1));
      for (let k = 1; k <= SHELLS; k++) {
        gl.uniform1f(U("uShell"), k / SHELLS);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
      }
      drawHair(m, fur, rep, off, lastMats);
    }
    // 3D threads (rugs): thin layers up to the pile's height (about 6 mm) over the rug's
    // face, and the fringe in knotted yarn.
    if (deep3) {
      const SH = 28;
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, textures[7]);
      for (let k = 1; k <= SH; k++) {
        gl.uniform1f(U("uShell"), k / SH);
        for (const r of m.ranges) {
          if (r.relief !== 1) continue;
          gl.uniform1f(U("uRelief"), 0.6 * perCm);
          gl.drawElements(gl.TRIANGLES, r.count, gl.UNSIGNED_INT, r.start * 4);
        }
      }
      gl.uniform1f(U("uShell"), 0); gl.uniform1f(U("uRelief"), 0); gl.uniform1f(U("uRoom"), 0);
      gl.bindTexture(gl.TEXTURE_2D, textures[4]);
    }
    if (fringe) drawFringe(fringe, lastMats, canvas.height);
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
  // Right- or middle-drag slides the view, scrolling zooms towards the pointer (to look at a
  // corner or the fringe up close), and a double-click brings the middle back.
  // With the direction brush on in 3D, a plain left drag paints, so Alt-drag or right-drag turns it.
  canvas.addEventListener("contextmenu", (e) => { if (view.brush || view.mode === "3d") e.preventDefault(); });
  let last = null, lightDrag = false, pan = false;
  const HALF = Math.tan(0.31);
  canvas.addEventListener("pointerdown", (e) => {
    if (view.brush && e.button === 0 && !e.altKey) return; // the direction brush owns the pointer
    canvas.setPointerCapture(e.pointerId);
    last = [e.clientX, e.clientY];
    lightDrag = e.shiftKey || view.mode === "lit";
    pan = !lightDrag && view.mode === "3d" && (e.button === 1 || (e.button === 2 && !view.brush));
    if (pan) e.preventDefault();
    canvas.classList.add("drag");
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!last) return;
    const dx = (e.clientX - last[0]) / canvas.clientWidth, dy = (e.clientY - last[1]) / canvas.clientHeight;
    last = [e.clientX, e.clientY];
    if (lightDrag) {
      view.lightAz -= dx * 4;
      view.lightEl = Math.min(1.5, Math.max(0.05, view.lightEl - dy * 3));
    } else if (pan) {
      const span = 2 * view.dist * HALF;
      view.panX = Math.min(2, Math.max(-2, view.panX + dx * span * (canvas.clientWidth / canvas.clientHeight)));
      view.panY = Math.min(2, Math.max(-2, view.panY - dy * span));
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
    const was = view.dist, r = canvas.getBoundingClientRect();
    view.dist = Math.min(9, Math.max(view.shape === "rug" ? 1.3 : 1.6, view.dist * Math.exp(e.deltaY * 0.001)));
    const k = (view.dist - was) * HALF;
    if (view.dist >= 4.2 && view.dist > was) { view.panX *= 0.8; view.panY *= 0.8; } else {
      view.panX += ((e.clientX - r.left - r.width / 2) / (r.height / 2)) * k;
      view.panY -= ((e.clientY - r.top - r.height / 2) / (r.height / 2)) * k;
    }
    render();
  }, { passive: false });
  canvas.addEventListener("dblclick", () => { if (view.mode !== "3d" || view.brush) return; view.panX = view.panY = 0; view.dist = Math.max(view.dist, 3); render(); });

  // Changing shape also moves the camera to suit it (a rug is best seen from above).
  function setShape(s) {
    if (!SHAPES[s]) s = "cloth";
    view.shape = s;
    Object.assign(view, SHAPES[s].cam || DEFAULT_CAM, { panX: 0, panY: 0 });
  }

  return { view, setMaps, render, setShape, pick, setOverlay, setHighlight, setGroom, gl };
}
