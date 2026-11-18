// Scrollwork: Owen Jones's account of how Chinese floral ornament is composed (Examples of
// Chinese Ornament, 1867). The principal flowers are fixed first on a symmetrical lattice (here
// the layer's own layout places them); a flowing stem then unites them; leaves and secondary
// masses spring from the stem; and the spaces left are filled with smaller buds, curls and dots
// "till the whole is filled up, and repose is obtained by evenness of tint".
//
// Everything is worked out once on the torus of the tile (so the result is seamless) in units
// of the tile width, cached, and drawn with wrap-around copies at any size.

export const SCROLL_DEFAULTS = {
  on: false, branches: 3, wave: 0.55, stem: 1, leaves: 0.6, leafSize: 1, fill: 0.7, buds: 0.5, seed: 1,
  leafCol: "f1", budCol: "f2",
};

const TAU = Math.PI * 2;
const cache = new Map();

function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const bez = (p0, p1, p2, p3, t) => {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
};

// The composition, in tile-width units (x in 0..1, y in 0..A where A = height / width).
// flowers: [{x, y, r}] from the layout. Returns lists of strokes and shapes to draw.
function compose(flowers, A, o) {
  const R = rng(o.seed);
  const out = { stems: [], leaves: [], buds: [], curls: [], dots: [] };
  const sw = 0.0055 * o.stem;                     // stem width
  const disks = [];                               // occupied space: [x, y, r]
  const stemPts = [];                             // points along stems, for curls and buds to grow from
  const wrapD = (dx, P) => dx - P * Math.round(dx / P);
  for (const f of flowers) disks.push([f.x, f.y, f.r]);
  // 2. Leaves spring from a stem, alternating sides, leaning along it.
  const leafL = 0.05 * o.leafSize;
  const leavesOn = (p0, p1, p2, p3, L, share, mark) => {
    const count = Math.floor((L / leafL) * o.leaves * 0.9 * share);
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5 + (R() - 0.5) * 0.4) / count;
      if (t < 0.12 || t > 0.85) continue;
      const a = bez(p0, p1, p2, p3, t), b = bez(p0, p1, p2, p3, Math.min(1, t + 0.01));
      const tg = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const side = k % 2 ? 1 : -1;
      const ang = tg + side * (0.7 + (R() - 0.5) * 0.35);
      const len = leafL * (0.8 + R() * 0.45);
      out.leaves.push({ x: a[0], y: a[1], a: ang, l: len, curl: side * (0.2 + R() * 0.25) });
      for (let s2 = 0.25; s2 <= 0.9; s2 += 0.22) mark(a[0] + Math.cos(ang) * len * s2, a[1] + Math.sin(ang) * len * s2, len * 0.2);
    }
  };

  // 1. The continuous stem: each flower joins its nearest neighbours (round the torus), taking
  // neighbours in well-spread directions; each join is an S-curve that leaves and meets the
  // flowers at their edge.
  const seen = new Set();
  const n = flowers.length;
  for (let i = 0; i < n; i++) {
    const p = flowers[i];
    const cand = [];
    for (let j = 0; j < n; j++) {
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
        if (j === i && !ox && !oy) continue;
        const q = flowers[j], dx = q.x + ox - p.x, dy = q.y + oy * A - p.y, d = Math.hypot(dx, dy);
        if (d < 1e-6) continue;
        cand.push({ j, ox, oy, dx, dy, d });
      }
    }
    cand.sort((a, b) => a.d - b.d || Math.atan2(a.dy, a.dx) - Math.atan2(b.dy, b.dx));
    const took = [];
    for (const c of cand) {
      if (took.length >= o.branches) break;
      if (c.d > cand[0].d * 1.9) break;
      const a = Math.atan2(c.dy, c.dx);
      if (took.some((t) => Math.abs(wrapD(a - t, TAU)) < 0.95)) continue;
      took.push(a);
      const key = i < c.j || (i === c.j && (c.ox > 0 || (c.ox === 0 && c.oy > 0)))
        ? `${i},${c.j},${c.ox},${c.oy}` : `${c.j},${i},${-c.ox},${-c.oy}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const q = flowers[c.j];
      const ux = c.dx / c.d, uy = c.dy / c.d;
      const p0 = [p.x + ux * p.r * 0.92, p.y + uy * p.r * 0.92];
      const p3 = [p.x + c.dx - ux * q.r * 0.92, p.y + c.dy - uy * q.r * 0.92];
      const L = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
      if (L < sw * 4) continue;
      const bend = (o.wave * 0.9) * (R() < 0.5 ? 1 : -1);
      const t0 = [ux * Math.cos(bend) - uy * Math.sin(bend), ux * Math.sin(bend) + uy * Math.cos(bend)];
      const t1 = [ux * Math.cos(-bend) - uy * Math.sin(-bend), ux * Math.sin(-bend) + uy * Math.cos(-bend)];
      const p1 = [p0[0] + t0[0] * L * 0.42, p0[1] + t0[1] * L * 0.42];
      const p2 = [p3[0] - t1[0] * L * 0.42, p3[1] - t1[1] * L * 0.42];
      out.stems.push({ p: [p0, p1, p2, p3], w: sw });
      const steps = Math.max(8, Math.ceil(L / (sw * 1.5)));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, pt = bez(p0, p1, p2, p3, t);
        disks.push([pt[0], pt[1], sw * 0.9]);
        if (k > 1 && k < steps - 1) stemPts.push(pt);
      }
      leavesOn(p0, p1, p2, p3, L, 1, (x, y, r) => disks.push([x, y, r]));
    }
  }

  // 3. Fill the spaces, always into the emptiest place left. A large space takes a side branch
  // from the nearest stem, leafed and ending in a bud (Jones's secondary masses); a smaller one a
  // bud on a short stalk or a curl; what remains takes dots.
  const G = 64, GA = Math.max(8, Math.round(G * A));
  const cx = [], cy = [], emp = [];
  for (let j = 0; j < GA; j++) for (let i = 0; i < G; i++) { cx.push((i + 0.5) / G); cy.push(((j + 0.5) / GA) * A); emp.push(1); }
  const addDisk = (x, y, r) => {
    for (let k = 0; k < cx.length; k++) {
      const d = Math.hypot(wrapD(cx[k] - x, 1), wrapD(cy[k] - y, A)) - r;
      if (d < emp[k]) emp[k] = d;
    }
  };
  for (const d of disks) addDisk(d[0], d[1], d[2]);
  const minDot = 0.007 + (1 - o.fill) * 0.03;
  const nearestStem = (x, y) => {
    let best = null, bd = Infinity;
    for (const s of stemPts) {
      const dx = wrapD(s[0] - x, 1), dy = wrapD(s[1] - y, A), d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = [x + dx, y + dy]; }
    }
    return best ? { p: best, d: Math.sqrt(bd) } : null;
  };
  const curve = (p0, p3, w, bendK) => {
    const dx = p3[0] - p0[0], dy = p3[1] - p0[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    const p1 = [p0[0] + dx * 0.33 + nx * L * bendK, p0[1] + dy * 0.33 + ny * L * bendK];
    const p2 = [p0[0] + dx * 0.7 + nx * L * bendK * 0.6, p0[1] + dy * 0.7 + ny * L * bendK * 0.6];
    out.stems.push({ p: [p0, p1, p2, p3], w });
    const steps = Math.max(6, Math.ceil(L / (w * 1.5)));
    for (let k = 1; k <= steps; k++) {
      const pt = bez(p0, p1, p2, p3, k / steps);
      addDisk(pt[0], pt[1], w * 1.2);
      if (k < steps - 1) stemPts.push(pt);
    }
    return [p0, p1, p2, p3, L];
  };
  const budAt = (p0, p1, p2, p3, r) => {
    const a = bez(p0, p1, p2, p3, 0.97), ang = Math.atan2(p3[1] - a[1], p3[0] - a[0]);
    const x = p3[0] + Math.cos(ang) * r * 0.5, y = p3[1] + Math.sin(ang) * r * 0.5;
    out.buds.push({ x, y, r, a: ang });
    addDisk(x + Math.cos(ang) * r * 0.2, y + Math.sin(ang) * r * 0.2, r * 1.05);
  };
  for (let iter = 0; iter < 700; iter++) {
    let k = 0;
    for (let q = 1; q < emp.length; q++) if (emp[q] > emp[k]) k = q;
    const e = emp[k];
    if (e < minDot) break;
    const x = cx[k], y = cy[k];
    const st = nearestStem(x, y);
    if (!st) { out.dots.push({ x, y, r: Math.min(e * 0.4, 0.008) }); addDisk(x, y, e * 0.9); continue; }
    const r = Math.min(e * 0.45, 0.032 * o.leafSize);
    if (e > 0.06 && o.buds > 0) {
      // Side branch into the space, ending in a bud, leafed on the way.
      const ux = (x - st.p[0]) / st.d, uy = (y - st.p[1]) / st.d;
      const end = [x - ux * r * 0.6, y - uy * r * 0.6];
      const [p0, p1, p2, p3, L] = curve(st.p, end, sw * 0.8, (R() < 0.5 ? 1 : -1) * 0.25);
      budAt(p0, p1, p2, p3, r);
      leavesOn(p0, p1, p2, p3, L, 0.75, addDisk);
    } else if (e > 0.028 && o.buds > 0 && R() < o.buds * 0.55) {
      const ux = (x - st.p[0]) / st.d, uy = (y - st.p[1]) / st.d;
      const end = [x - ux * r * 0.6, y - uy * r * 0.6];
      const [p0, p1, p2, p3] = curve(st.p, end, sw * 0.7, (R() < 0.5 ? 1 : -1) * 0.3);
      budAt(p0, p1, p2, p3, r * 0.85);
    } else if (e > minDot * 2 && st.d < e * 2.6) {
      const cr = Math.min(e * 0.6, 0.03), back = Math.atan2(st.p[1] - y, st.p[0] - x);
      out.curls.push({ x, y, r: cr, a: back, dir: R() < 0.5 ? 1 : -1, from: st.p, w: sw * 0.7 });
      addDisk(x, y, cr * 1.1);
      for (let t = 0.25; t < 1; t += 0.25) addDisk(st.p[0] + (x - st.p[0]) * t, st.p[1] + (y - st.p[1]) * t, sw);
    } else {
      const dr = Math.min(e * 0.38, 0.0075);
      out.dots.push({ x, y, r: dr });
      addDisk(x, y, Math.max(e * 0.9, dr * 1.8));
    }
  }
  return out;
}

// A leaf of length l along +x: a pointed blade with a slight curl and a midrib.
function leafPath(l, curl) {
  const w = l * 0.36, c = curl * l * 0.25;
  const p = new Path2D();
  p.moveTo(0, 0);
  p.bezierCurveTo(l * 0.25, -w + c, l * 0.7, -w * 0.8 + c, l, c * 1.6);
  p.bezierCurveTo(l * 0.7, w * 0.8 + c, l * 0.25, w + c, 0, 0);
  p.closePath();
  return p;
}

function curlPath(c) {
  // A tendril from the stem that winds into a spiral round (x, y), ending in a knob.
  const p = new Path2D();
  const a0 = c.a, R0 = c.r;
  const start = [c.x + Math.cos(a0) * R0, c.y + Math.sin(a0) * R0];
  const tan = [-Math.sin(a0) * c.dir, Math.cos(a0) * c.dir];
  p.moveTo(c.from[0], c.from[1]);
  p.quadraticCurveTo(start[0] - tan[0] * R0 * 0.9, start[1] - tan[1] * R0 * 0.9, start[0], start[1]);
  const turns = 1.35, steps = 40;
  for (let k = 1; k <= steps; k++) {
    const t = k / steps, ang = a0 + c.dir * t * turns * TAU, rr = R0 * (1 - 0.82 * t);
    p.lineTo(c.x + Math.cos(ang) * rr, c.y + Math.sin(ang) * rr);
  }
  return p;
}

// Draw the scrollwork for a layer whose flowers sit at `flowers` (pixel centres and radii in
// the W x Ht tile, unshifted). Colours come from the layer's colour set.
export function drawScroll(ctx, layer, flowersPx, W, Ht, colours, shift = 0) {
  const o = { ...SCROLL_DEFAULTS, ...layer.scroll };
  const A = Ht / W;
  const flowers = flowersPx.map((f) => ({ x: f.x / W, y: f.y / W, r: f.r / W }));
  const key = JSON.stringify([o, A, flowers.map((f) => [f.x.toFixed(4), f.y.toFixed(4), f.r.toFixed(4)])]);
  let S = cache.get(key);
  if (!S) {
    S = compose(flowers, A, o);
    if (cache.size > 24) cache.delete(cache.keys().next().value);
    cache.set(key, S);
  }
  const { ink, leaf, bud } = colours;
  const offs = [];
  for (const dy of [-A, 0, A]) for (const dx of [-1, 0, 1]) offs.push([dx, dy]);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const each = (fn) => {
    for (const [dx, dy] of offs) {
      ctx.setTransform(W, 0, 0, W, dx * W + shift, dy * W + shift);
      fn();
    }
  };
  // Stems.
  each(() => {
    ctx.strokeStyle = ink;
    for (const s of S.stems) {
      const [p0, p1, p2, p3] = s.p;
      ctx.lineWidth = s.w;
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]); ctx.stroke();
    }
    // Curls and bud stalks.
    for (const c of S.curls) {
      ctx.lineWidth = c.w;
      ctx.stroke(curlPath(c));
      const end = c.a + c.dir * 1.35 * TAU, rr = c.r * 0.18;
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.arc(c.x + Math.cos(end) * rr, c.y + Math.sin(end) * rr, c.w * 1.1, 0, TAU); ctx.fill();
    }
  });
  // Leaves: filled blades, outlined and ribbed in the line colour.
  each(() => {
    for (const lf of S.leaves) {
      ctx.save();
      ctx.translate(lf.x, lf.y); ctx.rotate(lf.a);
      const path = leafPath(lf.l, lf.curl);
      ctx.fillStyle = leaf; ctx.fill(path);
      ctx.strokeStyle = ink; ctx.lineWidth = lf.l * 0.05; ctx.stroke(path);
      ctx.lineWidth = lf.l * 0.035;
      ctx.beginPath(); ctx.moveTo(lf.l * 0.05, 0); ctx.quadraticCurveTo(lf.l * 0.5, lf.curl * lf.l * 0.12, lf.l * 0.85, lf.curl * lf.l * 0.32); ctx.stroke();
      ctx.restore();
    }
  });
  // Buds: a cup of petals with a calyx, opening away from the stem.
  each(() => {
    for (const b of S.buds) {
      ctx.save();
      ctx.translate(b.x, b.y); ctx.rotate(b.a);
      const r = b.r;
      const petals = new Path2D(), side = new Path2D();
      // Two outer petals opening either side, and a pointed centre petal over them.
      for (const sg of [-1, 1]) {
        side.moveTo(-r * 0.5, 0);
        side.bezierCurveTo(-r * 0.35, sg * r * 0.85, r * 0.35, sg * r * 0.95, r * 0.62, sg * r * 0.62);
        side.bezierCurveTo(r * 0.3, sg * r * 0.4, 0, sg * r * 0.2, -r * 0.5, 0);
      }
      petals.moveTo(-r * 0.5, 0);
      petals.bezierCurveTo(-r * 0.2, -r * 0.62, r * 0.6, -r * 0.42, r * 0.95, 0);
      petals.bezierCurveTo(r * 0.6, r * 0.42, -r * 0.2, r * 0.62, -r * 0.5, 0);
      ctx.fillStyle = bud; ctx.fill(side);
      ctx.strokeStyle = ink; ctx.lineWidth = r * 0.07; ctx.stroke(side);
      ctx.fillStyle = bud; ctx.fill(petals);
      ctx.strokeStyle = ink; ctx.lineWidth = r * 0.07; ctx.stroke(petals);
      const calyx = new Path2D();
      calyx.moveTo(-r * 0.75, 0);
      calyx.quadraticCurveTo(-r * 0.45, -r * 0.42, -r * 0.1, -r * 0.3);
      calyx.quadraticCurveTo(-r * 0.3, 0, -r * 0.1, r * 0.3);
      calyx.quadraticCurveTo(-r * 0.45, r * 0.42, -r * 0.75, 0);
      ctx.fillStyle = ink; ctx.fill(calyx);
      ctx.restore();
    }
    ctx.fillStyle = ink;
    for (const d of S.dots) { ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill(); }
  });
  ctx.restore();
}
