"""Motif Loom local server (standard library only).

    python serve.py [port]

Serves the app and library on 127.0.0.1, stores review decisions in data/review.json
and writes exported texture sets to exports/<name>/.
"""
import json
import os
import time
import re
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlparse

def _root():
    # Built as MotifLoom.exe, the code is unpacked to a temp folder, but the app files and the
    # data you edit stay on disk beside the exe (in motif-loom/ next to it, or the same folder).
    if getattr(sys, "frozen", False):
        base = os.path.dirname(os.path.abspath(sys.executable))
        inner = os.path.join(base, "motif-loom")
        return inner if os.path.isdir(os.path.join(inner, "app")) else base
    return os.path.dirname(os.path.abspath(__file__))


ROOT = _root()
if not getattr(sys, "frozen", False) and ROOT not in sys.path:  # python -I leaves the script folder off the path; the importer lives here
    sys.path.insert(0, ROOT)
DATA = os.path.join(ROOT, "data")


# Library thumbnails. Each motif's shapes are in data/motifs/<id>.json; its thumbnail is drawn
# from them when asked for, so the library does not keep a second copy of every motif. A file in
# data/svg/ is still served as it is (picture thumbnails of plate pieces, and older motifs).
THUMB_INK, THUMB_FILL = "#1b1612", {1: "#a8693a", 2: "#d8b582"}


def motif_svg(m):
    w, h = m["w"], m["h"]

    def d(cs):
        return "".join("M" + "L".join(f"{c[i]:.1f} {c[i + 1]:.1f}" for i in range(0, len(c), 2)) + "Z" for c in cs)

    def path(colour, cs, rule="evenodd"):
        s = d(cs)
        return f'<path fill="{colour}" fill-rule="{rule}" d="{s}"/>' if s else ""

    parts = []
    col = m.get("colours")
    if col:  # a piece from a plate: in the plate's own colours, on its ground
        parts.append(f'<rect x="{-w / 2:.1f}" y="{-h / 2:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{col["ground"]}"/>')
        for z, cs in m.get("fx", []):
            parts.append(path(col.get("f1" if z == 1 else "f2", "#888888"), cs))
        parts.append(path(col.get("ink", THUMB_INK), m["ink"]))
    else:  # fills under the ink, so fill-only patterns still show
        for zone in (1, 2):
            # Your own imports show their colour areas; the book motifs show as line work.
            own = [c for c, z in zip(m["ink"], m.get("z", [])) if z == zone] if str(m.get("id", "")).startswith("u_") else []
            extra = [c for zz, cs in m.get("fx", []) if zz == zone for c in cs]
            parts.append(path(THUMB_FILL[zone], own + extra, "evenodd" if extra else "nonzero"))
        parts.append(path(THUMB_INK, m["ink"]))  # holes in the ink show the fills beneath
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-w / 2:.1f} {-h / 2:.1f} {w:.1f} {h:.1f}">'
            + "".join(parts) + "</svg>")
EXPORTS = os.path.join(ROOT, "exports")
REVIEW = os.path.join(DATA, "review.json")
PRESETS = os.path.join(DATA, "presets.json")  # team material presets; share this file to share them
LOCK = threading.Lock()
GEN_SLOTS = threading.Semaphore(3)
GEN_CACHE = {}  # recent live-generated patterns, oldest first
SAFE = re.compile(r"^[A-Za-z0-9_\-]{1,80}$")


def read_review():
    if os.path.exists(REVIEW):
        with open(REVIEW) as f:
            return json.load(f)
    return {}


class Handler(SimpleHTTPRequestHandler):
    # Keep-alive: the Library loads thousands of small SVGs, and one connection per file can
    # exhaust Windows socket buffers (ERR_NO_BUFFER_SPACE).
    protocol_version = "HTTP/1.1"

    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        # Thumbnails and icons may be cached (the Library shows thousands); app code is
        # revalidated so edits show on reload; API answers are never cached.
        path = urlparse(self.path).path
        if path.startswith("/api/"):
            policy = "no-store"
        elif path.endswith((".svg", ".png", ".jpg")) and not path.startswith("/exports/"):
            policy = "max-age=600"
        else:
            policy = "no-cache"
        self.send_header("Cache-Control", policy)
        super().end_headers()

    def _json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/":
            self.send_response(302)
            self.send_header("Location", "/app/index.html")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if path == "/api/review":
            self._json(read_review())
            return
        if path == "/api/presets":
            self._json(json.load(open(PRESETS)) if os.path.exists(PRESETS) else [])
            return
        if path == "/api/user":
            p = os.path.join(DATA, "user.json")
            self._json(json.load(open(p)) if os.path.exists(p) else [])
            return
        if path == "/api/gen":
            self._gen(parse_qs(urlparse(self.path).query))
            return
        if path.startswith("/data/svg/") and path.endswith(".svg"):
            mid = unquote(path[10:-4])
            if SAFE.match(mid) and not os.path.exists(os.path.join(DATA, "svg", mid + ".svg")):
                src = os.path.join(DATA, "motifs", mid + ".json")
                if os.path.exists(src):
                    with open(src, encoding="utf-8") as f:
                        body = motif_svg(json.load(f)).encode()
                    self.send_response(200)
                    self.send_header("Content-Type", "image/svg+xml")
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "max-age=86400")
                    self.end_headers()
                    self.wfile.write(body)
                    return
        super().do_GET()

    def _gen(self, q):
        """A generated pattern rebuilt with new shape parameters: ?key=crackle&p=seed:4,n:60."""
        import cells  # needs NumPy and Pillow, so load it only when used
        key, p = q.get("key", [""])[0], q.get("p", [""])[0]
        try:
            values = {k: float(v) for k, v in (kv.split(":") for kv in p.split(",") if kv)}
        except ValueError:
            self._json({"error": "bad parameters"}, 400)
            return
        if key not in cells.gen.SPECS:
            self._json({"error": "unknown pattern"}, 404)
            return
        cache_key = key + "~" + p
        with LOCK:
            hit = GEN_CACHE.get(cache_key)
        if hit is None:
            with GEN_SLOTS:  # each build holds a few large arrays; keep only a few at once
                motif, svg = cells.generate(key, values)
            hit = {"motif": motif, "svg": svg}
            with LOCK:
                GEN_CACHE[cache_key] = hit
                while len(GEN_CACHE) > 160:
                    GEN_CACHE.pop(next(iter(GEN_CACHE)))
        self._json(hit)

    def do_POST(self):
        url = urlparse(self.path)
        n = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(n)
        if url.path == "/api/review":
            p = json.loads(body)
            ids, status = p.get("ids", []), p.get("status")
            if status not in ("approved", "rejected", "pending"):
                self._json({"error": "bad status"}, 400)
                return
            with LOCK:
                r = read_review()
                for i in ids:
                    if not SAFE.match(i):
                        continue
                    if status == "pending":
                        r.pop(i, None)
                    else:
                        r[i] = {**r.get(i, {}), "status": status}
                    if p.get("name") and len(ids) == 1:
                        r[i]["name"] = str(p["name"])[:80]
                with open(REVIEW, "w") as f:
                    json.dump(r, f, indent=0)
            self._json({"ok": True})
            return
        if url.path == "/api/presets":
            try:
                p = json.loads(body)
                name = re.sub(r"\s+", " ", str(p.get("name", ""))).strip()[:40]
                if not name:
                    raise ValueError("Give the preset a name.")
                if p.get("remove"):
                    entry = None
                else:
                    mat = p.get("material")
                    if not isinstance(mat, dict) or not isinstance(mat.get("ground"), dict):
                        raise ValueError("That is not a material.")
                    pal = p.get("palette")
                    if pal is not None and not (isinstance(pal, list) and len(pal) in (4, 7, 10) and all(isinstance(c, str) and re.match(r"^#[0-9a-fA-F]{6}$", c) for c in pal)):
                        raise ValueError("Bad palette.")
                    entry = {"name": name, "material": mat, "palette": pal}
                with LOCK:
                    items = json.load(open(PRESETS)) if os.path.exists(PRESETS) else []
                    items = [e for e in items if e["name"].lower() != name.lower()]
                    if entry:
                        items.append(entry)
                    with open(PRESETS, "w") as f:
                        json.dump(items, f, indent=1)
            except (ValueError, json.JSONDecodeError) as err:
                self._json({"error": str(err)}, 400)
                return
            self._json(items)
            return
        if url.path in ("/api/import", "/api/import/remove"):
            import import_art  # needs NumPy and Pillow, so load it only when used
            import_art.DATA, import_art.USER = DATA, os.path.join(DATA, "user.json")  # the real data folder, also when built
            q = parse_qs(url.query)
            try:
                with LOCK:
                    if url.path == "/api/import":
                        if not body or len(body) > 40_000_000:
                            raise ValueError("Send an image under 40 MB.")
                        res = import_art.import_artwork(body, q.get("name", [""])[0], q.get("mode", ["motif"])[0],
                                                        q.get("colours", ["auto"])[0], q.get("sharp", ["0"])[0] == "1")
                        e = res["entry"]
                        r = read_review()
                        r[e["id"]] = {"status": "approved", "name": e["name"]}
                    else:
                        mid = json.loads(body).get("id", "")
                        import_art.remove_artwork(mid)
                        r = read_review()
                        r.pop(mid, None)
                        res = {"ok": True}
                    with open(REVIEW, "w") as f:
                        json.dump(r, f, indent=0)
            except (ValueError, OSError) as err:
                self._json({"error": str(err)}, 400)
                return
            except Exception as err:  # unreadable image formats land here
                self._json({"error": f"Could not read that image ({type(err).__name__})."}, 400)
                return
            self._json(res)
            return
        if url.path == "/api/groom":
            # The Fur groom view saves its groom beside the mesh the Painter panel exported.
            q = parse_qs(url.query)
            g, name = q.get("g", [""])[0], q.get("file", [""])[0]
            if not SAFE.match(g) or name not in ("groom.bin", "groom.json") or len(body) > 64_000_000:
                self._json({"error": "bad name"}, 400)
                return
            d = os.path.join(EXPORTS, "_painter_fur", "groom", g)
            os.makedirs(d, exist_ok=True)
            tmp = os.path.join(d, name + ".part")
            with open(tmp, "wb") as f:
                f.write(body)
            # Painter and the baker read these files; on Windows a file open for reading cannot be
            # replaced, so try again for a moment rather than drop the connection.
            for k in range(40):
                try:
                    os.replace(tmp, os.path.join(d, name))
                    break
                except PermissionError:
                    if k == 39:
                        self._json({"error": f"{name} is busy"}, 503)
                        return
                    time.sleep(0.05)
            self._json({"ok": True})
            return
        if url.path == "/api/hairgroom":
            # The Hair Groom view: a zone's groom (<zone>.bin), Send to Painter (bake.json, which
            # the Motif Loom Hair panel watches), or the hair as curves (hair_*.usda).
            q = parse_qs(url.query)
            d, name = q.get("d", [""])[0], q.get("file", [""])[0]
            limit = 900_000_000 if name.endswith(".usda") else 64_000_000
            if not SAFE.match(d) or not re.match(r"^([a-z]{2,16}\.bin|[a-z]{2,16}\.guides\.json|bake\.json|hair_[a-z_]{1,24}\.usda)$", name) or len(body) > limit:
                self._json({"error": "bad name"}, 400)
                return
            folder = os.path.join(EXPORTS, "_painter_hair", d)
            if not os.path.isdir(folder):
                self._json({"error": "no such model"}, 404)
                return
            g = os.path.join(folder, "groom")
            os.makedirs(g, exist_ok=True)
            tmp = os.path.join(g, name + ".part")
            with open(tmp, "wb") as f:
                f.write(body)
            for k in range(40):
                try:
                    os.replace(tmp, os.path.join(g, name))
                    break
                except PermissionError:
                    if k == 39:
                        self._json({"error": f"{name} is busy"}, 503)
                        return
                    time.sleep(0.05)
            self._json({"ok": True})
            return
        if url.path == "/api/hairgroom/ping":
            self._json({"ok": True})
            return
        if url.path == "/api/export":
            q = parse_qs(url.query)
            folder, name = q.get("folder", [""])[0], unquote(q.get("file", [""])[0])
            if not SAFE.match(folder) or not re.match(r"^[A-Za-z0-9_\-]{1,120}\.(png|json)$", name):
                self._json({"error": "bad name"}, 400)
                return
            d = os.path.join(EXPORTS, folder)
            os.makedirs(d, exist_ok=True)
            with open(os.path.join(d, name), "wb") as f:
                f.write(body)
            self._json({"ok": True, "path": f"exports/{folder}/{name}"})
            return
        self._json({"error": "not found"}, 404)


if __name__ == "__main__":
    nums = [a for a in sys.argv[1:] if a.isdigit()]
    port = int(nums[0]) if nums else 8765
    class Server(ThreadingHTTPServer):
        # On Windows, address reuse lets a second server bind the same port, and requests then
        # stall at random between the two. Refuse instead, so only one Studio server runs.
        allow_reuse_address = os.name != "nt"
        daemon_threads = True

    url = f"http://127.0.0.1:{port}"
    open_browser = "--no-browser" not in sys.argv and (getattr(sys, "frozen", False) or "--browser" in sys.argv)
    try:
        server = Server(("127.0.0.1", port), Handler)
    except OSError:
        if open_browser:
            # Already running (launched twice): just show the Studio that is open.
            import webbrowser
            webbrowser.open(url)
            sys.exit(0)
        print(f"Motif Loom is already running on port {port}. Open {url}, "
              f"or stop the other server first (or pass another port: python -I serve.py 8766).")
        sys.exit(1)
    if not os.path.isdir(os.path.join(ROOT, "app")):
        print(f"Cannot find the app files next to the program (looked in {ROOT}).")
        input("Press Enter to close.")
        sys.exit(1)
    print(f"Motif Loom is running at {url}")
    print("Keep this window open while you work. Close it to stop the Studio.")
    if open_browser:
        import webbrowser
        threading.Timer(0.6, webbrowser.open, args=(url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
