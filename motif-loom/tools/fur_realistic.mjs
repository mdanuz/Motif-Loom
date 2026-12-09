// Make realistic: an AI finishing pass on a baked fur (MiniMax H3 image edit, run in a local
// ComfyUI). Our bake decides where every hair goes; H3 only makes the strands look real.
//
//   node fur_realistic.mjs <bake folder> [--strength 1] [--comfy http://127.0.0.1:8188]
//
// 1. The baked colour is lit with its own Normal and AO maps, so it reads as a photo of fur.
// 2. Its edges are padded (wrapped for a tiling coat, mirrored for one laid over the model's UVs),
//    so the AI sees what each edge joins; big maps go in overlapping pieces.
// 3. H3 turns each piece into a photo of real fur, keeping the tufts and the direction.
// 4. The AI pieces are blended back with a narrow cross-fade (and the padding folded onto the far
//    side for a tiling coat, so it still tiles without a seam).
// 5. The new T_Fur_BaseColor.png is the AI's photo of the hair, its broad colour pulled back to the
//    bake's (so painted colours and markings stay); Realism blends between that and the bake.
//    Normal, Height, Flow and the rest stay ours. The plain bake is kept as T_Fur_BaseColor_baked.png.
//
// The AI photo is cached (T_Fur_AIPhoto.png) while the hair and the layout of the markings stay
// the same: a change of colour or Realism only re-tints, in a moment.
// If ComfyUI is not running, it is started from MOTIFLOOM_COMFY (a ComfyUI portable folder) or
// the usual places, and left running. Progress: one JSON line per step on stdout.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { png, readPNG } from "./pngio.mjs";
import { MATERIAL_PRESETS } from "../app/material.js";
import { seamPortals } from "./seams.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VERSION = 3;
const say = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const DIR = process.argv[2];
const STRENGTH = +arg("--strength", 1);
// What the fur is on: auto (from the preset), plush (a plush toy), animal (a real animal's coat),
// faux (faux fur fabric), rug (a rug's pile), or custom (--describe "your own words").
// --named 0: the colours are the artist's own (My base colour), so the preset's pattern is not named.
const NAMED = arg("--named", "1") !== "0";
const LOOK = arg("--look", "auto"), DESCRIBE = String(arg("--describe", "")).slice(0, 300);
const COMFY = (arg("--comfy", process.env.MOTIFLOOM_COMFY_URL || "http://127.0.0.1:8188")).replace(/\/$/, "");
// H3 is native at about 16 MP (4096 x 4096) and works from about 4 to 20 MP. A map up to 4096 goes in
// one piece, with 128 px of context round it (4352 x 4352, 19 MP); bigger maps go in pieces that
// cross-fade over FADE px in the middle of their shared context. Small maps are sent at no less than
// MIN_MP and scaled back. Always at least the map's own resolution: smaller, each hair is a pixel
// wide and the AI paints blobs.
const CORE = 4096, PAD = 128, FADE = 64, MATCH = 16, MIN_MP = 4.2;   // MATCH: blur (px) of the colour pulled back
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (b) => crypto.createHash("sha1").update(b).digest("hex");

// ---- images as float arrays ---------------------------------------------------------------
function load(file, ch) {
  const { w, h, data } = readPNG(fs.readFileSync(file));
  const a = new Float32Array(w * h * ch);
  for (let i = 0; i < w * h; i++) for (let c = 0; c < ch; c++) a[i * ch + c] = data[i * 4 + c] / 255;
  return { w, h, ch, a };
}
function resize(img, W, H) {          // bilinear (area-averaged when shrinking by 2 or more)
  let src = img;
  while (src.w >= W * 2 && src.h >= H * 2) {
    const w2 = src.w >> 1, h2 = src.h >> 1, o = new Float32Array(w2 * h2 * src.ch), ch = src.ch;
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) for (let c = 0; c < ch; c++) {
      const s = (i, j) => src.a[((2 * y + j) * src.w + 2 * x + i) * ch + c];
      o[(y * w2 + x) * ch + c] = (s(0, 0) + s(1, 0) + s(0, 1) + s(1, 1)) / 4;
    }
    src = { w: w2, h: h2, ch, a: o };
  }
  if (src.w === W && src.h === H) return src;
  const { w, h, ch, a } = src, o = new Float32Array(W * H * ch);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) * h / H - 0.5)), y0 = Math.floor(fy), y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) * w / W - 0.5)), x0 = Math.floor(fx), x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
      for (let c = 0; c < ch; c++) {
        const p = (xx, yy) => a[(yy * w + xx) * ch + c];
        o[(y * W + x) * ch + c] = (p(x0, y0) * (1 - tx) + p(x1, y0) * tx) * (1 - ty) + (p(x0, y1) * (1 - tx) + p(x1, y1) * tx) * ty;
      }
    }
  }
  return { w: W, h: H, ch, a: o };
}
const toRGBA = (img) => {
  const o = new Uint8Array(img.w * img.h * 4);
  for (let i = 0; i < img.w * img.h; i++) for (let c = 0; c < 3; c++) o[i * 4 + c] = Math.max(0, Math.min(255, Math.round(img.a[i * img.ch + (img.ch === 1 ? 0 : c)] * 255)));
  return o;
};
// Gaussian blur of one channel (3 box passes each way); wrap: the edges join (a tiling coat).
function blur(a, w, h, sigma, wrap) {
  const r = Math.max(1, Math.round(Math.sqrt(4 * sigma * sigma + 1) / 2 - 0.5)), n = 2 * r + 1;
  let src = Float32Array.from(a), dst = new Float32Array(a.length);
  const idx = (i, m) => (wrap ? ((i % m) + m) % m : Math.max(0, Math.min(m - 1, i)));
  for (let pass = 0; pass < 6; pass++) {
    const horiz = pass % 2 === 0, L = horiz ? w : h, M = horiz ? h : w;
    for (let m = 0; m < M; m++) {
      const at = (i) => (horiz ? m * w + idx(i, L) : idx(i, L) * w + m);
      let s = 0;
      for (let i = -r; i <= r; i++) s += src[at(i)];
      for (let i = 0; i < L; i++) { dst[horiz ? m * w + i : i * w + m] = s / n; s += src[at(i + r + 1)] - src[at(i - r)]; }
    }
    [src, dst] = [dst, src];
  }
  return src;
}

// ---- ComfyUI --------------------------------------------------------------------------------
async function up() { try { return (await fetch(COMFY + "/system_stats", { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; } }
function comfyFolder() {
  const c = [process.env.MOTIFLOOM_COMFY, "H:/ComfyUI_windows_portable", "C:/ComfyUI_windows_portable", "D:/ComfyUI_windows_portable",
    path.join(process.env.USERPROFILE || "", "ComfyUI_windows_portable")].filter(Boolean);
  return c.find((d) => fs.existsSync(path.join(d, "python_embeded", "python.exe")) && fs.existsSync(path.join(d, "ComfyUI", "main.py")));
}
async function ensureComfy() {
  if (await up()) return;
  const dir = comfyFolder(), port = new URL(COMFY).port || "8188";
  if (!dir) throw new Error(`ComfyUI is not running at ${COMFY}, and no ComfyUI portable folder was found. Start ComfyUI, or set MOTIFLOOM_COMFY to its folder.`);
  say({ msg: "Starting ComfyUI…" });
  const log = fs.openSync(path.join(dir, "motifloom_comfy.log"), "a");
  spawn(path.join(dir, "python_embeded", "python.exe"), ["-s", "ComfyUI/main.py", "--windows-standalone-build", "--listen", "127.0.0.1", "--port", port],
    { cwd: dir, detached: true, stdio: ["ignore", log, log], windowsHide: true }).unref();
  for (let t = 0; t < 240; t++) { await sleep(1000); if (await up()) return; }
  throw new Error("ComfyUI did not start within 4 minutes (see motifloom_comfy.log in its folder).");
}
async function h3(rgba, size, name, prompt, seed) {
  // Sent at its own size (the workflow's resize node stops at 16 MP; the model goes to about 20),
  // or scaled up to MIN_MP for a small map; a multiple of 32 either way.
  const S = Math.ceil(Math.max(size, Math.sqrt(MIN_MP * 1e6)) / 32) * 32;
  if (S !== size) {
    const f = new Float32Array(size * size * 3);
    for (let i = 0; i < size * size; i++) for (let c = 0; c < 3; c++) f[i * 3 + c] = rgba[i * 4 + c] / 255;
    rgba = toRGBA(resize({ w: size, h: size, ch: 3, a: f }, S, S));
  }
  const body = new FormData();
  body.append("image", new Blob([fs.readFileSync(await png(path.join(DIR, "_ai_in.png"), S, rgba, 3))], { type: "image/png" }), name);
  body.append("overwrite", "true");
  const u = await fetch(COMFY + "/upload/image", { method: "POST", body });
  if (!u.ok) throw new Error("ComfyUI refused the upload: " + (await u.text()).slice(0, 200));
  const wf = JSON.parse(fs.readFileSync(path.join(HERE, "comfy", "h3_fur_realistic.json"), "utf8"));
  wf["45"].inputs.image = (await u.json()).name;
  wf["43"].inputs.value = prompt;
  wf["48"].inputs.input = ["45", 0];
  delete wf["56"];
  wf["38"].inputs.seed = seed;
  const q = await fetch(COMFY + "/prompt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt: wf }) });
  const qj = await q.json();
  if (!q.ok || !qj.prompt_id) throw new Error("ComfyUI could not run the H3 workflow: " + JSON.stringify(qj.node_errors || qj.error || qj).slice(0, 300));
  for (;;) {
    await sleep(1000);
    const h = (await (await fetch(COMFY + "/history/" + qj.prompt_id)).json())[qj.prompt_id];
    if (!h) continue;
    if (h.status && h.status.status_str === "error") {
      const m = (h.status.messages || []).find((x) => x[0] === "execution_error");
      throw new Error("H3 failed: " + (m ? m[1].exception_message : "unknown error").trim().split("\n")[0]);
    }
    const im = h.outputs && h.outputs["9"] && h.outputs["9"].images && h.outputs["9"].images[0];
    if (!im) { if (h.status && h.status.completed) throw new Error("H3 returned no image"); continue; }
    const r = await fetch(`${COMFY}/view?filename=${encodeURIComponent(im.filename)}&subfolder=${encodeURIComponent(im.subfolder)}&type=${im.type}`);
    const { w, h: hh, data } = readPNG(Buffer.from(await r.arrayBuffer()));
    const a = new Float32Array(w * hh * 3);
    for (let i = 0; i < w * hh; i++) for (let c = 0; c < 3; c++) a[i * 3 + c] = data[i * 4 + c] / 255;
    return resize({ w, h: hh, ch: 3, a }, size, size).a;
  }
}

// ---- the pass ---------------------------------------------------------------------------------
function promptFor(meta) {
  const label = NAMED ? String(meta.label || meta.preset || "fur").replace(/^a_/, "").replace(/[^a-z0-9 -]/gi, " ").trim().toLowerCase() : "";
  const look = LOOK === "auto" ? (meta.animal ? "animal" : "faux") : LOOK;
  const keep = "Keep exactly the same pattern and markings in the same places and shapes, the same hair direction, "
    + "the same partings and swirls, and the same colours. ";
  const end = "Not painted, not stylised, no brush strokes, no objects, no background: fill the whole frame with the surface.";
  const what = {
    plush: [`a close-up photograph of the soft fur fabric of a real plush toy (a stuffed toy covered in ${label ? label + "-pattern plush" : "plush in exactly the colours and pattern of the picture"}), photographed straight from above in soft daylight. `,
      "Real plush: dense soft synthetic pile of fine polyester fibres, slightly glossy, even length, gently brushed in one direction, "
      + "the pattern printed or dyed into the fibres, a little fluffy at the tips, soft shading between the tufts."],
    animal: [`a macro photograph of a real ${label ? label + "'s" : "animal's"} coat, natural dense animal fur lying along the body, photographed straight from above in soft daylight. `,
      "Real hair: thousands of fine individual hairs with a soft natural sheen, slightly varied in tone, finer tips, "
      + "a soft undercoat showing between them, gentle natural shadows."],
    faux: [`a close-up photograph of real ${label ? label + " " : ""}faux fur fabric, photographed straight from above in soft daylight. `,
      "Real faux fur: a deep soft synthetic pile of fine fibres with a gentle sheen, natural tips and depth between the tufts, slightly varied in tone."],
    rug: [`a close-up photograph of a real ${label ? label + " " : ""}shag rug's pile, photographed straight from above in soft daylight. `,
      "Real rug pile: dense yarn tufts of fine fibres, natural depth and soft shadows between the tufts, slightly varied in tone."],
  }[look];
  if (look === "custom" || !what)
    return `Turn <Picture 1> into a realistic close-up photograph, straight from above in soft daylight, of: ${DESCRIBE || (label ? label + " " : "") + "fur"}. ` + keep
      + "Make every fibre look real, with natural depth, sheen and tips. " + end;
  return `Turn <Picture 1> into ${what[0]}` + keep + what[1] + " " + end;
}

// The AI's photo of the whole map, at the map's own size (RGB, 0..1).
async function aiPhoto(alb, nrm, ao, wrap, prompt) {
  const W = alb.w;
  // Lit like a photo: soft light from the upper left, shadowed by the AO.
  const L = [-0.4, 0.5, 0.77], ll = Math.hypot(...L), lit = new Float32Array(W * W * 3);
  for (let i = 0; i < W * W; i++) {
    const nx = nrm.a[i * 3] * 2 - 1, ny = nrm.a[i * 3 + 1] * 2 - 1, nz = nrm.a[i * 3 + 2] * 2 - 1;
    const d = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / ll), sh = (0.35 + 0.65 * d) * (0.4 + 0.6 * ao.a[i]) * 1.25;
    for (let c = 0; c < 3; c++) lit[i * 3 + c] = alb.a[i * 3 + c] * sh;
  }
  // The padded canvas, and the pieces laid over it.
  const C = W + 2 * PAD, at = (x) => (wrap ? ((x % W) + W) % W : x < 0 ? -x - 1 : x >= W ? 2 * W - x - 1 : x);
  const k = Math.ceil(W / CORE), win = Math.ceil(W / k) + 2 * PAD;
  const acc = new Float32Array(C * C * 3), wt = new Float32Array(C * C);
  const ramp = (i) => Math.max(0, Math.min(1, (Math.min(i, win - 1 - i) - (PAD - FADE / 2) + 0.5) / FADE));
  let piece = 0;
  const t0 = Date.now();
  for (let py = 0; py < k; py++) for (let px = 0; px < k; px++) {
    const ox = k === 1 ? 0 : Math.round((px * (C - win)) / (k - 1)), oy = k === 1 ? 0 : Math.round((py * (C - win)) / (k - 1));
    const rgba = new Uint8Array(win * win * 4);
    for (let y = 0; y < win; y++) for (let x = 0; x < win; x++) {
      const si = (at(oy + y - PAD) * W + at(ox + x - PAD)) * 3, o = (y * win + x) * 4;
      for (let c = 0; c < 3; c++) rgba[o + c] = Math.max(0, Math.min(255, Math.round(lit[si + c] * 255)));
    }
    const left = piece ? Math.round(((Date.now() - t0) / piece) * (k * k - piece) / 1000) : 0;
    say({ msg: `AI: piece ${++piece} of ${k * k}` + (left ? ` (about ${Math.max(1, Math.round(left / 60))} min left)…` : "…"), piece, of: k * k });
    const img = await h3(rgba, win, `motifloom_fur_${process.pid}_${piece}.png`, prompt, 1000 + piece);
    for (let y = 0; y < win; y++) for (let x = 0; x < win; x++) {
      const w8 = ramp(x) * ramp(y), j = (oy + y) * C + ox + x;
      if (!w8) continue;
      for (let c = 0; c < 3; c++) acc[j * 3 + c] += img[(y * win + x) * 3 + c] * w8;
      wt[j] += w8;
    }
  }
  // Back onto the map: the padding folded onto the far side (wrap) or dropped (mirror).
  const out = new Float32Array(W * W * 3), ow = new Float32Array(W * W);
  for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
    const j = y * C + x;
    if (!wt[j]) continue;
    const inside = x >= PAD && x < PAD + W && y >= PAD && y < PAD + W;
    if (!inside && !wrap) continue;
    const t = at(y - PAD) * W + at(x - PAD);
    for (let c = 0; c < 3; c++) out[t * 3 + c] += acc[j * 3 + c];
    ow[t] += wt[j];
  }
  for (let i = 0; i < W * W; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] /= ow[i] || 1;
  return out;
}

// The AI's hair in the bake's colours: its broad colour (a MATCH px blur) pulled back to the
// bake's, so painted colours and markings stay, while the hairs, sheen and depth are the AI's.
function retint(alb, photo, wrap, realism) {
  const n = alb.w, N = n * n, s = MATCH * Math.max(1, n / 2048) ** 0.5, out = new Uint8Array(N * 4);
  const ch = (a, c) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i * 3 + c]; return o; };
  for (let c = 0; c < 3; c++) {
    const ba = blur(ch(alb.a, c), n, n, s, wrap), bp = blur(ch(photo, c), n, n, s, wrap);
    for (let i = 0; i < N; i++) {
      const v = photo[i * 3 + c] * Math.max(0.3, Math.min(3.5, ba[i] / (bp[i] + 1e-3)));
      out[i * 4 + c] = Math.max(0, Math.min(255, Math.round((alb.a[i * 3 + c] + (v - alb.a[i * 3 + c]) * realism) * 255)));
    }
  }
  return out;
}

// Seams on a groomed (UV-space) map: the AI paints each UV island on its own, so the two sides
// of a cut come back in slightly different colours. From the groom's mesh (tools/seams.mjs) each
// pixel just outside an island knows the matching pixel inside the island across the cut. Both
// sides' local colour (a blur over island pixels only) is pulled halfway to the other's, fading
// in over the band, then the band outside each island takes the other side's pixels so Painter's
// filtering and mipmaps blend the same colour on both sides.
function fixSeams(out, n, SP) {
  const N = n * n, { inside, src, dist, pairs, W } = SP, s = Math.max(2, n / 512);
  const m = new Float32Array(N);
  for (let i = 0; i < N; i++) m[i] = inside[i];
  const bm = blur(m, n, n, s, false), loc = [];
  for (let c = 0; c < 3; c++) {
    const v = new Float32Array(N);
    for (let i = 0; i < N; i++) v[i] = inside[i] ? out[i * 4 + c] : 0;
    const b = blur(v, n, n, s, false);
    for (let i = 0; i < N; i++) b[i] = bm[i] > 1e-3 ? b[i] / bm[i] : 0;
    loc.push(b);
  }
  // offsets at the inside pixels near the cut: half the difference to the other side
  const off = [new Float32Array(N), new Float32Array(N), new Float32Array(N)], wt = new Float32Array(N);
  for (const i of pairs) {
    if (bm[i] < 0.05) continue;
    const j = src[i], w = 1 - dist[i] / W;
    for (let c = 0; c < 3; c++) off[c][j] += w * 0.5 * (loc[c][i] - loc[c][j]);
    wt[j] += w;
  }
  const S = Math.max(3, W / 3), bw = blur(wt, n, n, S, false), reach = blur(Float32Array.from(wt, (x) => (x > 0 ? 1 : 0)), n, n, S, false);
  for (let c = 0; c < 3; c++) {
    const b = blur(off[c], n, n, S, false);
    for (let i = 0; i < N; i++) {
      if (!inside[i] || bw[i] < 1e-4) continue;
      const d = (b[i] / bw[i]) * Math.min(1, reach[i] * 2);
      out[i * 4 + c] = Math.max(0, Math.min(255, Math.round(out[i * 4 + c] + d)));
    }
  }
  for (const i of pairs) { const j = src[i]; out[i * 4] = out[j * 4]; out[i * 4 + 1] = out[j * 4 + 1]; out[i * 4 + 2] = out[j * 4 + 2]; }
  return pairs.length;
}

// A small, colour-free print of the markings: if it changes, the AI photo is out of date.
function layoutPrint(alb) {
  const g = 32, n = alb.w, q = new Float32Array(g * g);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 3;
    q[Math.floor((y * g) / n) * g + Math.floor((x * g) / n)] += 0.299 * alb.a[i] + 0.587 * alb.a[i + 1] + 0.114 * alb.a[i + 2];
  }
  let m = 0, v = 0;
  for (const x of q) m += x / q.length;
  for (const x of q) v += (x - m) ** 2 / q.length;
  return Array.from(q, (x) => +((x - m) / (Math.sqrt(v) + 1e-6)).toFixed(2));
}

async function main() {
  if (!DIR || !fs.existsSync(path.join(DIR, "T_Fur_BaseColor.png"))) throw new Error("Give a fur bake folder (it holds T_Fur_BaseColor.png).");
  const meta = JSON.parse(fs.readFileSync(path.join(DIR, "fur.json"), "utf8"));
  const aiFile = path.join(DIR, "ai.json"), ai = fs.existsSync(aiFile) ? JSON.parse(fs.readFileSync(aiFile, "utf8")) : {};
  const colFile = path.join(DIR, "T_Fur_BaseColor.png"), bakedFile = path.join(DIR, "T_Fur_BaseColor_baked.png");
  // The colour to start from: the plain bake. If T_Fur_BaseColor.png is our own last output, the
  // plain one is the copy kept beside it; otherwise it is a fresh bake: keep a copy of it.
  const colBuf = fs.readFileSync(colFile);
  if (hash(colBuf) !== ai.realHash || !fs.existsSync(bakedFile)) fs.writeFileSync(bakedFile, colBuf);
  const alb = load(bakedFile, 3), n = alb.w, wrap = !meta.groomed;
  const nrmBuf = fs.readFileSync(path.join(DIR, "T_Fur_Normal.png"));
  const key = `${VERSION}:${hash(nrmBuf)}:${NAMED ? 1 : 0}:${LOOK}:${LOOK === "custom" ? DESCRIBE : ""}`, photoFile = path.join(DIR, "T_Fur_AIPhoto.png"), print = layoutPrint(alb);
  const same = ai.photoKey === key && fs.existsSync(photoFile) && Array.isArray(ai.print) && ai.print.length === print.length
    && print.reduce((d, x, i) => d + Math.abs(x - ai.print[i]), 0) / print.length < 0.15;
  let photo;
  if (same) {
    say({ msg: "AI photo is up to date: re-tinting only." });
    photo = load(photoFile, 3).a;
  } else {
    await ensureComfy();
    const nrm = load(path.join(DIR, "T_Fur_Normal.png"), 3), ao = load(path.join(DIR, "T_Fur_AO.png"), 1);
    const P = MATERIAL_PRESETS[meta.preset] || {};
    photo = await aiPhoto(alb, nrm, ao, wrap, promptFor({ ...meta, label: P.label, animal: P.group === "animal" }));
    const enc = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) for (let c = 0; c < 3; c++) enc[i * 4 + c] = Math.max(0, Math.min(255, Math.round(photo[i * 3 + c] * 255)));
    await png(photoFile, n, enc, 3);
    fs.rmSync(path.join(DIR, "_ai_in.png"), { force: true });
    fs.rmSync(path.join(DIR, "T_Fur_AIDetail.png"), { force: true });
  }
  const out = retint(alb, photo, wrap, Math.max(0, Math.min(1, STRENGTH)));
  const g = meta.settings && meta.settings.groom, obj = g && g.dir ? path.join(g.dir, "mesh.obj") : "";
  if (meta.groomed && meta.settings.seams !== false && obj && fs.existsSync(obj)) {
    try {
      say({ msg: "Mending the seams…" });
      const SP = seamPortals(obj, n, Math.max(8, Math.round(n / 64)), g.textureSet || "");
      for (let k = 0; k < 3; k++) fixSeams(out, n, SP);
    } catch (e) { process.stderr.write(`seams: ${(e && e.stack) || e}\n`); }
  }
  await png(colFile, n, out, 3);
  fs.writeFileSync(aiFile, JSON.stringify({ version: VERSION, photoKey: key, print, realism: STRENGTH, realHash: hash(fs.readFileSync(colFile)), at: new Date().toISOString() }));
  say({ ok: true, maps: { BaseColor: colFile }, photo: path.join(DIR, "T_Fur_AIPhoto.png") });
}

main().catch((e) => { say({ ok: false, error: String((e && e.message) || e) }); process.exit(1); });
