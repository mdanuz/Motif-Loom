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

// api: { project(), isRug(p), view(p), bake(p), title(p), about(p), carpets, palettes, recolour(p, cols), randomize(p), edit(p) }
let themeWatch = null, api, room = null, items = [], loaded = false, queue = [], working = false, undoItem = null, failed = "";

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
  $("srRandom").onclick = randomizeFront;
  $("srRoll").onclick = nextRoll;
  $("srUndo").onclick = async () => {
    const u = undoItem; undoItem = null;
    if (!u) return;
    // Put back what was taken down, or what a new design replaced.
    const k = u.swap ? items.findIndex((x) => x.id === u.swap) : -1;
    if (k >= 0) { const gone = items[k]; items[k] = u.it; hang(k); await save(u.it); try { await store("readwrite", (s) => s.delete(gone.id)); } catch (e) { console.error(e); } }
    else if (items.length < MAX) { items.splice(Math.min(u.i, items.length), 0, u.it); hang(u.i); await save(u.it); }
  };
  $("srFillSix").onclick = () => { closeMenus(); fillSix(); };
  $("srEmptyFill").onclick = fillSix;
  $("srEmptyAdd").onclick = addMine;
  document.addEventListener("keydown", (e) => {
    if ($("showroom").hidden || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.("input,select,textarea")) return;
    const act = { ArrowRight: () => room?.next(), ArrowLeft: () => room?.prev(), ArrowDown: () => { room?.full(true); paintCaption(); }, ArrowUp: () => { room?.full(false); paintCaption(); },
      Home: () => room?.go(0), End: () => room?.go(items.length - 1), r: randomizeFront, R: randomizeFront, o: nextRoll, O: nextRoll }[e.key];
    if (act) { e.preventDefault(); e.stopImmediatePropagation(); act(); }
  }, true);
  new ResizeObserver(fit).observe($("srStage"));
  renderMenu();
}
const closeMenus = () => { $("srMenu").open = false; };
// Whether the rugs turned aside roll up into tubes or hang flat. Remembered; rolled to begin with.
const rollNow = () => { try { return localStorage.getItem("motifloom.showroom.roll") !== "0"; } catch { return true; } };
function nextRoll() {
  const on = !rollNow();
  try { localStorage.setItem("motifloom.showroom.roll", on ? "1" : "0"); } catch {}
  if (room) { room.look.roll = on; room.redraw(); }
  paintCaption();
}

export async function openShowroom(on) {
  if (!on) { room?.run(false); return; }
  if (!room) {
    try { room = createShowroom($("srCanvas"), { onFront: paintCaption }); } catch (e) { console.error(e); }
    if (!room) { $("srStatus").textContent = "The showroom needs WebGL, which this browser does not offer."; return; }
  }
  const p = api.project();
  // The backdrop follows the theme, now and when it is switched.
  const theme = () => { room.look.dark = document.documentElement.dataset.theme !== "light"; room.redraw(); };
  theme();
  room.look.roll = rollNow();
  if (!themeWatch) { themeWatch = new MutationObserver(theme); themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); }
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
        const view = api.view(r.project);
        items.push({ ...r, packed: undefined, maps, view, thumb: view.rugRatio > 0 ? r.thumb : thumbOf(maps, view) }); // round ones drawn upright now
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
  $("srRandom").disabled = working || queue.length > 0;
  $("srUndo").textContent = undoItem?.swap ? "Undo new design" : "Put it back";
  $("srUndo").hidden = !undoItem;
  if (!it) return;
  $("srName").textContent = it.name; $("srAbout").textContent = it.sub; $("srCount").textContent = `${String(i + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`;
  $("srPrev").disabled = i === 0; $("srNext").disabled = i === n - 1;
  $("srFull").textContent = room.open ? "Fold it up" : "Show full length";
  // A round rug always hangs whole.
  $("srFull").disabled = room.round; $("srFull").title = room.round ? "A round rug always hangs whole" : "Down arrow opens it out, Up arrow folds it";
  $("srRoll").textContent = rollNow() ? "Hang flat" : "Roll them up";
  [...$("srThumbs").children].forEach((b, k) => { b.classList.toggle("on", k === i); if (k === i) b.scrollIntoView({ block: "nearest", inline: "nearest" }); });
}

// The rug as it hangs, small: the picture turned a quarter, its long side upright; a round rug as drawn.
function thumbOf(maps, view) {
  const n = maps.n, c = el("canvas", { width: n, height: n });
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(maps.alb.buffer, maps.alb.byteOffset, n * n * 4), n, n), 0, 0);
  const ratio = view.rugRatio || 1, s = view.rugSize || 1, H = 104, W = Math.round(H * ratio), t = el("canvas", { width: W, height: H }), g = t.getContext("2d");
  g.imageSmoothingQuality = "high"; g.translate(W / 2, H / 2); if (view.rugRatio > 0) g.rotate(-Math.PI / 2);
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
      const old = job.replace ? items.indexOf(job.replace) : -1;
      if (old >= 0) {
        // A new design for a rug on the rack: it takes that rug's place, and the old one can come back.
        it.at = job.replace.at; items[old] = it;
        undoItem = { it: { ...job.replace, rug: null }, i: old, swap: it.id };
        hang(old);
        await save(it);
        try { await store("readwrite", (s) => s.delete(job.replace.id)); } catch (e) { console.error(e); }
      } else {
        items.push(it);
        const front = room.front;
        hang(total > 1 || done ? (done ? front : first) : items.length - 1);
        await save(it);
      }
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
// A new design for the rug in front, as the Studio's Randomize would make it, woven in its place.
function randomizeFront() {
  const it = items[room?.front];
  if (!it || working || queue.length) return;
  const base = it.name.replace(/, new design( \d+)?$/, ""), n = +(it.name.match(/, new design (\d+)$/)?.[1] || (it.name !== base ? 1 : 0)) + 1;
  queue.push({ name: n > 1 ? `${base}, new design ${n}` : `${base}, new design`, replace: it, make: () => api.randomize(structuredClone(it.project)) });
  paintCaption();
  weave();
}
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
