// The Showroom screen: the rack (showroom3d.js), what hangs on it, and ways to fill it. Each rug is
// kept with its baked maps in the browser's own database, so the rack is there again next time
// without baking.

import { createShowroom } from "./showroom3d.js";
import { downloadBlob } from "./zip.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const MAX = 12, MAPS = ["alb", "nrm", "dir", "orm", "relief"];

// ---- Keeping the rack ----
let dbP = null;
const db = () => (dbP ||= new Promise((ok, no) => {
  const r = indexedDB.open("motifloom-showroom", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("rugs", { keyPath: "id" });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
}));
async function store(mode, fn) {
  const d = await db();
  return new Promise((ok, no) => { const t = d.transaction("rugs", mode), q = fn(t.objectStore("rugs")); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); });
}
const squeeze = async (u8) => ("CompressionStream" in window ? new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer() : u8);
const expand = async (b) => ("DecompressionStream" in window ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()) : new Uint8Array(b));
async function keep(it) {
  const { id, name, sub, project, thumb, at, maps } = it, packed = { n: maps.n };
  for (const k of MAPS) if (maps[k]) packed[k] = await squeeze(maps[k]);
  await store("readwrite", (s) => s.put({ id, name, sub, project, thumb, at, packed }));
}

// api: { project(), isRug(p), view(p), bake(p), title(p), about(p), carpets, palettes, recolour(p, cols), edit(p) }
let api, room = null, items = [], loaded = false, queue = [], working = false, undoItem = null, failed = "";

export function wireShowroom(hooks) {
  api = hooks;
  $("srPrev").onclick = () => room?.prev();
  $("srNext").onclick = () => room?.next();
  $("srFull").onclick = () => { room?.full(!room.open); paintCaption(); };
  $("srIn").onclick = () => room?.zoomBy(0.75);
  $("srOut").onclick = () => room?.zoomBy(1.34);
  $("srAdd").onclick = addMine;
  $("srPicture").onclick = async () => { const it = items[room?.front]; if (it) downloadBlob(await room.picture(), `${it.name.replace(/[^A-Za-z0-9]+/g, "_")}_showroom.png`); };
  $("srEdit").onclick = () => { const it = items[room?.front]; if (it) api.edit(structuredClone(it.project)); };
  $("srRemove").onclick = () => removeAt(room?.front ?? -1);
  $("srUndo").onclick = async () => { const u = undoItem; undoItem = null; if (u && items.length < MAX) { items.splice(Math.min(u.i, items.length), 0, u.it); hang(u.i); await save(u.it); } };
  $("srFillSix").onclick = () => { closeMenus(); fillSix(); };
  $("srEmptyFill").onclick = fillSix;
  $("srEmptyAdd").onclick = addMine;
  document.addEventListener("keydown", (e) => {
    if ($("showroom").hidden || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.("input,select,textarea")) return;
    const act = { ArrowRight: () => room?.next(), ArrowLeft: () => room?.prev(), ArrowDown: () => { room?.full(true); paintCaption(); }, ArrowUp: () => { room?.full(false); paintCaption(); },
      Home: () => room?.go(0), End: () => room?.go(items.length - 1) }[e.key];
    if (act) { e.preventDefault(); e.stopImmediatePropagation(); act(); }
  }, true);
  new ResizeObserver(fit).observe($("srStage"));
  renderMenu();
}
const closeMenus = () => { $("srMenu").open = false; };

export async function openShowroom(on) {
  if (!on) { room?.run(false); return; }
  if (!room) {
    try { room = createShowroom($("srCanvas"), { onFront: paintCaption }); } catch (e) { console.error(e); }
    if (!room) { $("srStatus").textContent = "The showroom needs WebGL, which this browser does not offer."; return; }
  }
  const p = api.project();
  room.look.floorKind = p.floorKind || "oak"; room.look.floorScale = p.floorScale || 1;
  $("srAdd").disabled = !api.isRug(p); $("srEmptyAdd").disabled = !api.isRug(p);
  renderMenu();
  fit(); room.run(true);
  if (!loaded) {
    loaded = true;
    status("Hanging your rugs…");
    try {
      const rows = (await store("readonly", (s) => s.getAll())).sort((a, b) => a.at - b.at);
      for (const r of rows) {
        const maps = { n: r.packed.n };
        for (const k of MAPS) if (r.packed[k]) maps[k] = await expand(r.packed[k]);
        items.push({ ...r, packed: undefined, maps, view: api.view(r.project) });
      }
    } catch (e) { console.error(e); }
    status("");
    hang(0);
  } else paintCaption();
}

function fit() {
  if (!room || $("showroom").hidden) return;
  const b = $("srStage").getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  if (b.width > 4 && b.height > 4) room.size(Math.round(b.width * d), Math.round(b.height * d));
}
function status(t) { $("srStatus").textContent = t; $("srStatus").hidden = !t; }

// Everything on the rack again, with rug i in front.
function hang(i) {
  room?.set(items, Math.max(0, Math.min(items.length - 1, i)));
  const rail = $("srThumbs");
  rail.replaceChildren(...items.map((it, k) => {
    const b = el("button", { type: "button", className: "srthumb", title: it.name, ariaLabel: `Show ${it.name}` }, el("img", { src: it.thumb, alt: "" }));
    b.onclick = () => room.go(k);
    return b;
  }));
  paintCaption();
}
function paintCaption() {
  const n = items.length, i = room?.front ?? 0, it = items[i];
  $("srEmpty").hidden = n > 0 || working || queue.length > 0;
  $("srFoot").hidden = !n;
  $("srPicture").disabled = !n;
  $("srUndo").hidden = !undoItem;
  if (!it) return;
  $("srName").textContent = it.name; $("srAbout").textContent = it.sub; $("srCount").textContent = `${i + 1} of ${n}`;
  $("srPrev").disabled = i === 0; $("srNext").disabled = i === n - 1;
  $("srFull").textContent = room.open ? "Fold it up" : "Show full length";
  [...$("srThumbs").children].forEach((b, k) => { b.classList.toggle("on", k === i); if (k === i) b.scrollIntoView({ block: "nearest", inline: "nearest" }); });
}

// The rug as it hangs, small: the picture turned a quarter, its long side upright.
function thumbOf(maps, view) {
  const n = maps.n, c = el("canvas", { width: n, height: n });
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(maps.alb.buffer, maps.alb.byteOffset, n * n * 4), n, n), 0, 0);
  const ratio = view.rugRatio || 1, s = view.rugSize || 1, H = 104, W = Math.round(H * ratio), t = el("canvas", { width: W, height: H }), g = t.getContext("2d");
  g.imageSmoothingQuality = "high"; g.translate(W / 2, H / 2); g.rotate(-Math.PI / 2);
  g.drawImage(c, (n * (1 - s)) / 2, (n * (1 - s * ratio)) / 2, n * s, n * s * ratio, -H / 2, -W / 2, H, W);
  return t.toDataURL("image/png");
}
async function save(it) { try { await keep(it); } catch (e) { console.error(e); failed = "This browser would not save the rack, so it will be empty next time."; status(failed); } }

// ---- Adding ----
// jobs: [{ name, make: () => project | Promise }], woven one at a time while the rack stays usable.
function add(jobs) {
  const space = MAX - items.length - queue.length - (working ? 1 : 0);
  if (space <= 0) { status(`The rack holds ${MAX} rugs. Take one down to add another.`); setTimeout(() => status(""), 4000); return; }
  queue.push(...jobs.slice(0, space));
  paintCaption();
  if (!working) weave();
}
async function weave() {
  working = true;
  let done = 0;
  const first = items.length;
  while (queue.length) {
    const job = queue.shift(), total = done + 1 + queue.length;
    status(total > 1 ? `Weaving ${done + 1} of ${total}: ${job.name}…` : `Weaving ${job.name}…`);
    try {
      const project = await job.make(), out = await api.bake(project), maps = { n: out.n };
      for (const k of MAPS) if (out[k]) maps[k] = new Uint8Array(out[k].buffer, out[k].byteOffset, out[k].byteLength);
      const view = api.view(project), at = Math.max(Date.now(), (items.at(-1)?.at || 0) + 1);
      const it = { id: `${at}-${Math.random().toString(36).slice(2, 7)}`, at, name: job.name, sub: api.about(project), project, view, maps, thumb: thumbOf(maps, view) };
      items.push(it);
      const front = room.front;
      hang(total > 1 || done ? (done ? front : first) : items.length - 1);
      await save(it);
    } catch (e) { console.error(e); failed = `${job.name} could not be woven: ${e.message.split("\n")[0]}`; }
    done++;
  }
  working = false;
  status(failed); failed = "";
  paintCaption();
}
function addMine() {
  const p = api.project();
  if (!api.isRug(p)) return;
  closeMenus();
  add([{ name: api.title(p), make: () => structuredClone(p) }]);
}
export function addToShowroom() { addMine(); }
// Six carpets from six traditions, so the rack shows its range.
function fillSix() { add(["Tabriz Herati", "Heriz", "Kashmir Paisley", "Beni Ourain", "Peking", "Star Ushak"].map((n) => api.carpets.find((c) => c.name === n)).filter(Boolean)); }
async function removeAt(i) {
  const it = items[i];
  if (!it) return;
  items.splice(i, 1);
  undoItem = { it: { ...it, rug: null }, i };
  hang(Math.min(i, items.length - 1));
  try { await store("readwrite", (s) => s.delete(it.id)); } catch (e) { console.error(e); }
}

function renderMenu() {
  const host = $("srMenuList"), p = api.project(), mine = api.isRug(p);
  const row = (c, title, go) => {
    const b = el("button", { type: "button", className: "srrow", title: title || "" }, el("span", { className: "nm", textContent: c.name }), el("span", { className: "cswatch" }, ...c.colours.slice(0, 4).map((x) => { const i = el("i"); i.style.background = x; return i; })));
    b.onclick = go;
    return b;
  };
  const parts = [el("div", { className: "grouphead", textContent: "Your rug in other dyes" })];
  if (mine) {
    const all = el("button", { type: "button", className: "ghost wide", textContent: "Hang it in all of these" });
    const jobs = api.palettes.map((c) => ({ name: `${api.title(p)}, ${c.name}`, make: () => api.recolour(p, c.colours) }));
    all.onclick = () => { closeMenus(); add(jobs); };
    parts.push(...api.palettes.map((c, i) => row(c, `Hang your rug dyed ${c.name}`, () => add([jobs[i]]))), all);
  } else parts.push(el("p", { className: "hint", textContent: "Make a Round rug or a Rectangle rug in the Studio first." }));
  let group = "";
  for (const c of api.carpets) {
    if (c.group !== group) { group = c.group; parts.push(el("div", { className: "grouphead", textContent: group })); }
    parts.push(row(c, c.about, () => add([c])));
  }
  host.replaceChildren(...parts);
}
export const showroomState = () => ({ room, items, queue, working });
