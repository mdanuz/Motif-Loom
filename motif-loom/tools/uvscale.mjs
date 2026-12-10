// How big the UV layout is laid out, place by place, against the model's surface, so the fur can be
// the same real size everywhere. UV islands are rarely laid out evenly: a head packed small in the
// layout would otherwise carry hair twice as long and coarse as the body, and legs given extra room
// would carry short, fine hair. For each cell of the groom grid (S x S) this gives
//   uvs   how long a hair of the coat's real length is in the layout here, against the average
//         (0.5: the layout is half size here, so hairs are drawn half as long, half as thick and
//         four times as many per UV area: on the model they come out the same as everywhere)
// plus uvMore (the most hairs per UV area any place needs, against the average) and uvMax (the
// longest uvs). Only the size is evened out; a skewed or stretched layout still skews the hair.
import fs from "node:fs";

let cached = null;
const LO = 1 / 3, HI = 2;   // past these the layout is too uneven to make up for (or a stray triangle)

function readFur(text, textureSet) {
  const P = [], T = [], groups = new Map();
  let mtl = "";
  for (const line of text.split("\n")) {
    const c0 = line.charCodeAt(0);
    if (c0 !== 118 && c0 !== 117 && c0 !== 102) continue;          // v, vt, usemtl, f
    const p = line.trim().split(/\s+/);
    if (p[0] === "v") P.push(+p[1], +p[2], +p[3]);
    else if (p[0] === "vt") T.push(+p[1], +p[2]);
    else if (p[0] === "usemtl") mtl = p.slice(1).join(" ");
    else if (p[0] === "f") {
      const c = p.slice(1).map((q) => q.split("/")).map((a) => [(+a[0] > 0 ? +a[0] - 1 : P.length / 3 + +a[0]), a[1] ? (+a[1] > 0 ? +a[1] - 1 : T.length / 2 + +a[1]) : -1]);
      if (c.some((x) => x[1] < 0)) continue;
      if (!groups.has(mtl)) groups.set(mtl, []);
      const g = groups.get(mtl);
      for (let k = 1; k + 1 < c.length; k++) g.push(c[0], c[k], c[k + 1]);
    }
  }
  const tris = textureSet && groups.has(textureSet) ? groups.get(textureSet) : [...groups.values()].flat();
  return { P, T, tris };
}

export function uvScale(objFile, S, textureSet = "") {
  const key = `${objFile}|${fs.statSync(objFile).mtimeMs}|${S}|${textureSet}`;
  if (cached?.key === key) return cached;
  const { P, T, tris } = readFur(fs.readFileSync(objFile, "utf8"), textureSet);
  const nt = tris.length / 3, A3 = new Float64Array(nt), Au = new Float64Array(nt);
  let s3 = 0, su = 0;
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]];
    const e1 = [0, 1, 2].map((q) => P[b[0] * 3 + q] - P[a[0] * 3 + q]), e2 = [0, 1, 2].map((q) => P[c[0] * 3 + q] - P[a[0] * 3 + q]);
    const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
    A3[t] = Math.hypot(cx, cy, cz) / 2;
    const u1 = T[b[1] * 2] - T[a[1] * 2], v1 = T[b[1] * 2 + 1] - T[a[1] * 2 + 1], u2 = T[c[1] * 2] - T[a[1] * 2], v2 = T[c[1] * 2 + 1] - T[a[1] * 2 + 1];
    Au[t] = Math.abs(u1 * v2 - u2 * v1) / 2;
    s3 += A3[t]; su += Au[t];
  }
  const g = su > 0 ? Math.sqrt(s3 / su) : 1;           // model units per UV unit, on average
  // Each triangle's size, painted into the grid (each cell the mean of what covers it).
  const N = S * S, sum = new Float32Array(N), wt = new Float32Array(N);
  for (let t = 0; t < nt; t++) {
    if (Au[t] < 1e-14 || A3[t] <= 0) continue;
    const q = Math.min(HI, Math.max(LO, g / Math.sqrt(A3[t] / Au[t])));    // uvs of this triangle
    const px = [0, 1, 2].map((k) => { const c = tris[t * 3 + k]; return [T[c[1] * 2] * S, (1 - T[c[1] * 2 + 1]) * S]; });
    const area = (px[1][0] - px[0][0]) * (px[2][1] - px[0][1]) - (px[2][0] - px[0][0]) * (px[1][1] - px[0][1]);
    const x0 = Math.max(0, Math.floor(Math.min(px[0][0], px[1][0], px[2][0]))), x1 = Math.min(S - 1, Math.ceil(Math.max(px[0][0], px[1][0], px[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(px[0][1], px[1][1], px[2][1]))), y1 = Math.min(S - 1, Math.ceil(Math.max(px[0][1], px[1][1], px[2][1])));
    if (Math.abs(area) < 1e-9) {                        // smaller than a cell: its centre cell
      const x = Math.min(S - 1, Math.max(0, Math.floor((px[0][0] + px[1][0] + px[2][0]) / 3))), y = Math.min(S - 1, Math.max(0, Math.floor((px[0][1] + px[1][1] + px[2][1]) / 3)));
      sum[y * S + x] += q; wt[y * S + x] += 1;
      continue;
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const p0 = x + 0.5, p1 = y + 0.5;
      const w0 = ((px[1][0] - p0) * (px[2][1] - p1) - (px[2][0] - p0) * (px[1][1] - p1)) / area;
      const w1 = ((px[2][0] - p0) * (px[0][1] - p1) - (px[0][0] - p0) * (px[2][1] - p1)) / area;
      if (w0 < -0.02 || w1 < -0.02 || 1 - w0 - w1 < -0.02) continue;
      sum[y * S + x] += q; wt[y * S + x] += 1;
    }
  }
  // Smoothed over a few cells inside the layout (triangle to triangle the size steps), so the hair
  // changes size gradually, never in a visible line.
  const R = Math.max(2, Math.round(S / 128)), tmpS = new Float32Array(N), tmpW = new Float32Array(N);
  const pass = (aS, aW, bS, bW, horiz) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let s = 0, w = 0;
      for (let k = -R; k <= R; k++) {
        const xx = horiz ? x + k : x, yy = horiz ? y : y + k;
        if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue;
        const j = yy * S + xx; s += aS[j]; w += aW[j];
      }
      bS[y * S + x] = s; bW[y * S + x] = w;
    }
  };
  const covered = Uint8Array.from(wt, (w) => (w > 0 ? 1 : 0));
  pass(sum, wt, tmpS, tmpW, true);
  pass(tmpS, tmpW, sum, wt, false);
  // Outside the layout (where seams carry hair across): the nearest island's size.
  const uvs = new Float32Array(N).fill(-1), queue = new Int32Array(N);
  let qh = 0, qt = 0;
  for (let i = 0; i < N; i++) if (covered[i] && wt[i] > 0) { uvs[i] = sum[i] / wt[i]; queue[qt++] = i; }
  while (qh < qt) {
    const i = queue[qh++], x = i % S, y = (i / S) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, y > 0 ? i - S : -1, y < S - 1 ? i + S : -1]) {
      if (j >= 0 && uvs[j] < 0) { uvs[j] = uvs[i]; queue[qt++] = j; }
    }
  }
  let more = 1, mx = 1;
  for (let i = 0; i < N; i++) {
    if (uvs[i] < 0) uvs[i] = 1;
    if (covered[i]) { more = Math.max(more, 1 / (uvs[i] * uvs[i])); mx = Math.max(mx, uvs[i]); }
  }
  cached = { key, uvs, uvMore: Math.min(9, more), uvMax: mx };
  return cached;
}

// The groom with the layout's size laid on (a copy that shares the rest).
export function uvGroom(GR, U) {
  return { ...GR, key: `${GR.key}|uvs`, uvs: U.uvs, uvMore: U.uvMore, uvMax: U.uvMax };
}
