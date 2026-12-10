"""Substance 3D Painter plugin: bring a Motif Loom export in as a material.

Install: copy this file into Painter's python/plugins folder (Python > Plugins Folder), then
Python > Reload Plugins and tick "substance_painter_motifloom". A "Motif Loom" menu appears with
"Import export folder…".

With a project open, it imports the folder's maps as project resources and adds a folder to the
active texture set holding one fill layer, with BaseColor, Normal, Height, Roughness, Metallic, AO
and Opacity assigned to the matching channels (Height only when there is no Normal map, which already
carries its relief). Channels the texture set lacks are added where
Painter allows it, otherwise skipped and listed. The fill repeats the tile across the UVs (ask for
how many repeats), and the folder can be saved as a smart material: right-click it > Create smart
material.

Fur (Faux fur, Shag, Curly locks, the animal furs): Painter paints surfaces and cannot grow real
hair, so the fur comes in as its strands drawn into the maps. It reads well face on; the outline
stays smooth. For hair that breaks the silhouette, use the Blender importer, which grows strands.
On Painter's OpenPBR shader (2026) fur also gets a soft Fuzz layer.
The fur's flow map (FurFlow) is left in the folder for engine fur shaders.

Fur generator (Motif Loom > Fur generator, a dock panel): works like a generator. Pick one of
the 30 furs (Faux fur, Plush, Shag, Curly sheepskin, the animal furs), set length, curl, density,
guard hairs, thickness, tips, comb angle, matting, colours and markings (stripes, spots,
rosettes, patches), and the fill layer re-bakes with Motif Loom's own fur in a few seconds.
Tiling and Fuzz change at once. Settings are saved in the project per layer: select the layer and
press Edit selected to carry on. Needs Node.js (nodejs.org) and the motif-loom folder (asked once).

Grooming (Groom… in the panel): exports this project's mesh and opens it in Motif Loom's Fur groom
view in the browser, with live fur and brushes: Comb, Part, Smooth, Noise, Twist, Clump, Fluff,
Length, Density, Erase. Bake to Painter there sends the groom back, and the layer re-bakes with the
hair lying, growing and thinning as groomed. A groomed layer's maps cover the mesh's own UVs (its
Tiling is then set in the groom view as Fur tiles). Remove groom goes back to the tiling coat.

Painting the groom in Painter (Paint in Painter in the panel): adds a "Fur groom" folder above
the fur, with fill layers Longer, Shorter, Thinner, Clump and Fluff, each with a black mask. Paint
their masks white with any brush (stencils, symmetry and pressure work as usual); when you stop,
the panel exports the amounts (user channels Fur length, Fur density, Fur clump, Fur fluff) and
re-bakes the fur. The direction still comes from the browser groom, if there is one; the painted
amounts are laid on top of it.

Set the project's normal map format to match the export (DirectX or OpenGL in project.json).
"""
import glob
import json
import os

import substance_painter.layerstack as ls
import substance_painter.project as project
import substance_painter.resource as resource
import substance_painter.textureset as ts
import substance_painter.ui as ui

try:
    from PySide6 import QtWidgets
except ImportError:  # Painter 9 ships PySide2
    from PySide2 import QtWidgets

def _ct(*names):
    return [getattr(ts.ChannelType, n) for n in names if hasattr(ts.ChannelType, n)]


# Each map, and the channels it can go to: the classic PBR name first, then the OpenPBR name
# that Painter 2026's default shader uses.
CHANNELS = {
    "BaseColor": _ct("BaseColor"), "Normal": _ct("Normal"), "Height": _ct("Height"),
    "Roughness": _ct("Roughness", "SpecularRoughness"), "Metallic": _ct("Metallic", "BaseMetalness"),
    "AO": _ct("AO"), "Opacity": _ct("Opacity"),
}
# Formats for channels added on import, by name of the ChannelFormat member.
FORMATS = {"Height": "L16F", "AO": "L8", "Opacity": "L8", "Metallic": "L8", "Roughness": "L8"}
_menu = None


def _meta(folder):
    hits = glob.glob(os.path.join(folder, "*_project.json"))
    if not hits:
        return {}
    with open(hits[0], encoding="utf-8") as f:
        return json.load(f)


def _add_channel(stack, name, channel):
    """Add a channel the texture set lacks, where this Painter version allows it."""
    fmt = getattr(ts.ChannelFormat, FORMATS.get(name, "L8"), None)
    if fmt is None or not hasattr(stack, "add_channel"):
        return False
    try:
        stack.add_channel(channel, fmt)
        return True
    except Exception:
        return False


def _tile(layer, repeats):
    """Repeat the tile across the UVs: the fill's UV scale."""
    try:
        p = layer.get_projection_parameters()
        t = p.uv_transformation
        t.scale = [float(repeats), float(repeats)]
        p.uv_transformation = t
        layer.set_projection_parameters(p)
        return True
    except Exception:
        return False


def _fuzz(stack, fill, exp, added):
    """Fur on a shader with a fuzz layer (OpenPBR, Painter 2026): a soft fibre sheen over the
    strands, so the coat reads soft at grazing angles. Tinted a little lighter than the coat."""
    want = _ct("FuzzWeight"), _ct("FuzzColor"), _ct("FuzzRoughness")
    if not all(want):
        return
    try:
        import substance_painter.colormanagement as cm
    except ImportError:
        return
    pal = exp.get("palette") or ["#9a9a9a"]
    h = pal[0].lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    # The second highlight of real hair is light that went through the hair: tinted by it, so the
    # fuzz takes the coat's own colour, a little brighter, rather than a pale sheen.
    lift = lambda v: min(1.0, v * 1.1 + 0.04)
    for (ch,), fmt, value in ((want[0], "L8", 0.85), (want[1], "sRGB8", (lift(r), lift(g), lift(b))), (want[2], "L8", 0.6)):
        try:
            if not stack.has_channel(ch):
                stack.add_channel(ch, getattr(ts.ChannelFormat, fmt))
                added.append(ch.name)
            col = cm.Color(*value) if isinstance(value, tuple) else cm.Color(value, value, value)
            fill.set_source(ch, col)
        except Exception:
            pass


def import_folder(folder, repeats=1):
    if not project.is_open():
        raise RuntimeError("Open a project first.")
    meta = _meta(folder)
    name = os.path.basename(os.path.normpath(folder))
    stack = ts.get_active_stack()
    group = ls.insert_group(ls.InsertPosition.from_textureset_stack(stack))
    group.set_name("Motif Loom " + name)
    fill = ls.insert_fill(ls.InsertPosition.inside_node(group, ls.NodeStack.Substack))
    fill.set_name(name)
    used, added, skipped = [], [], []
    for suffix, options in CHANNELS.items():
        hits = glob.glob(os.path.join(folder, f"T_*_{suffix}.png"))
        if not hits or not options:
            continue
        # The normal map already carries the height's relief; Painter would add the two and
        # double every bump, so Height goes in only where there is no normal map.
        if suffix == "Height" and glob.glob(os.path.join(folder, "T_*_Normal.png")):
            continue
        channel = next((c for c in options if stack.has_channel(c)), options[0])
        if not stack.has_channel(channel):
            if _add_channel(stack, suffix, channel):
                added.append(suffix)
            else:
                skipped.append(suffix)
                continue
        res = resource.import_project_resource(hits[0], resource.Usage.TEXTURE)
        fill.set_source(channel, res.identifier())
        used.append(suffix)
    tiled = _tile(fill, repeats)
    exp = meta.get("export", {})
    if exp.get("fur"):
        _fuzz(stack, fill, exp, added)
    return {"used": used, "added": added, "skipped": skipped, "normal_format": exp.get("normal", "?"),
            "fur": bool(exp.get("fur")), "tiled": tiled, "group": group.get_name()}


def _ask():
    win = ui.get_main_window()
    folder = QtWidgets.QFileDialog.getExistingDirectory(win, "Motif Loom export folder")
    if not folder:
        return
    repeats, ok = QtWidgets.QInputDialog.getInt(win, "Motif Loom", "Repeats of the tile across the UVs:", 1, 1, 64)
    if not ok:
        return
    try:
        r = import_folder(folder, repeats)
        msg = f"Imported: {', '.join(r['used'])}."
        if r["added"]:
            msg += f" Added channels: {', '.join(r['added'])}."
        if r["skipped"]:
            msg += f" Skipped (no such channel in this texture set): {', '.join(r['skipped'])}."
        if not r["tiled"]:
            msg += " Set the repeats yourself on the fill layer (UV Transformations > Scale)."
        msg += f" The export's normals are {r['normal_format']}; make sure the project uses the same."
        msg += f" To keep it as a material: right-click the folder \"{r['group']}\" > Create smart material."
        if r["fur"]:
            msg += " Fur comes in as strands drawn into the maps; the outline stays smooth in Painter."
        QtWidgets.QMessageBox.information(win, "Motif Loom", msg)
    except Exception as e:  # report instead of failing silently
        QtWidgets.QMessageBox.warning(win, "Motif Loom", str(e))


# ---- Fur generator ---------------------------------------------------------------------------
# A dock panel that works like a generator: pick a fur, set its length, curl, colours and
# markings, and the fill layer updates. Each change bakes new maps with Motif Loom's own fur
# (tools/fur_bake.mjs, run with Node.js), so what you get is the same fur as in the Studio.
# Tiling and fuzz change at once; the rest re-bakes in a few seconds. The settings are kept in
# the project, per layer, so a saved project can be opened and edited again.

import shutil
import socket
import time

try:
    from PySide6 import QtCore, QtGui
except ImportError:
    from PySide2 import QtCore, QtGui


_TOASTS = []
_HOOKS = []      # Painter event callbacks, removed when the plugin closes
_FILTERS = []    # Qt event filters, removed when the plugin closes


class _StrokeWatch(QtCore.QObject):
    """Calls back when a mouse button is let go over Painter's 3D or 2D view: a stroke has ended."""

    def __init__(self, callback):
        super().__init__()
        self.callback = callback
        _FILTERS.append(self)
        QtWidgets.QApplication.instance().installEventFilter(self)

    VIEWS = ("Viewer3DWindow", "TextureViewerWindow", "Viewer3D", "TextureViewer")

    def eventFilter(self, obj, ev):
        # The 3D and 2D views are native windows; a mouse button let go on one ends a stroke.
        try:
            if ev.type() == QtCore.QEvent.MouseButtonRelease and obj.objectName() in self.VIEWS:
                self.callback()
        except Exception:
            pass
        return False


class _Toast(QtWidgets.QLabel):
    """A small notice over Painter's window (bottom centre), so you can see the fur working while
    the panel is out of sight: what it is doing, a spinner while busy, then the result."""
    SPIN = "◐◓◑◒"

    def __init__(self):
        super().__init__(ui.get_main_window())
        _TOASTS.append(self)
        self.setAttribute(QtCore.Qt.WA_TransparentForMouseEvents)
        self.setAttribute(QtCore.Qt.WA_ShowWithoutActivating)
        self.setStyleSheet("QLabel { background: rgba(24, 24, 28, 225); color: #f0e6d6; border: 1px solid #d9a35b;"
                           " border-radius: 8px; padding: 8px 14px; font-size: 13px; }")
        self.text_, self.frame, self.busy = "", 0, False
        self.spin = QtCore.QTimer(self, interval=150)
        self.spin.timeout.connect(self._tick)
        self.hider = QtCore.QTimer(self, singleShot=True)
        self.hider.timeout.connect(self.hide)
        self.hide()

    def say(self, text, busy=True, hold=4000):
        self.text_, self.busy = text, busy
        self.hider.stop()
        if busy:
            self.spin.start()
        else:
            self.spin.stop()
            self.hider.start(hold)
        self._tick()
        self.show()
        self.raise_()

    def _tick(self):
        self.frame += 1
        self.setText((self.SPIN[self.frame % 4] + "  " if self.busy else "") + self.text_)
        self.adjustSize()
        w = self.parentWidget()
        if w is not None:
            self.move(max(0, (w.width() - self.width()) // 2), max(0, w.height() - self.height() - 70))

META = "motifloom"
MARKINGS = [("none", "None"), ("stripes", "Stripes"), ("tiger", "Tiger stripes"), ("spots", "Spots"),
            ("rosettes", "Rosettes"), ("patches", "Patches"), ("classic", "Classic tabby swirls"),
            ("tortie", "Tortoiseshell mottle"), ("calico", "Calico patches")]
# Sliders: key in the ground settings, label, low, high, step, and which fur types show it.
SLIDERS = [
    ("puff", "Length", 0, 1, 0.01, "fur shag curly"), ("curl", "Curl", 0, 1, 0.01, "fur shag curly"),
    ("density", "Density", 0.5, 1.8, 0.05, "fur shag curly"), ("guard", "Guard hairs", 0, 1, 0.01, "fur"),
    ("soft", "Softness", 0, 1, 0.01, "fur shag curly"),
    ("thick", "Thickness", 0.3, 3, 0.05, "fur shag curly"), ("tipWidth", "Tip width", 0.05, 1, 0.01, "fur shag curly"),
    ("tip", "Frosted tips", 0, 1, 0.01, "fur shag curly"), ("angle", "Comb angle", -180, 180, 5, "fur shag curly"),
    ("clump", "Clumps", 0, 1, 0.01, "fur pelt"), ("clump2", "Small clumps", 0, 1, 0.01, "pelt"),
    ("stray", "Flyaways", 0, 0.15, 0.005, "fur pelt"), ("depth", "Depth", 0, 1, 0.01, "pelt"),
    # as the Motif Loom Hair panel has them
    ("lengthVar", "Length variation", 0, 1, 0.01, "fur shag pelt"), ("curlSize", "Curl size", 0.2, 3, 0.05, "fur shag pelt"),
    ("lift", "Lift", 0, 1, 0.01, "fur shag pelt"), ("spread", "Spread", 0, 1, 0.01, "fur shag pelt"),
    ("whorls", "Whorls", 0, 1, 0.01, "fur shag pelt"), ("patchy", "Patchiness", 0, 1, 0.01, "fur shag pelt"),
    ("opacity", "Opacity", 0.2, 1, 0.01, "fur shag pelt"), ("colourVar", "Colour variation", 0, 1, 0.01, "fur shag pelt"),
    ("greys", "Greys", 0, 1, 0.01, "fur shag pelt"), ("roughness", "Roughness", 0.1, 1, 0.01, "fur shag curly"),
    ("groomed", "Groomed", 0, 1, 0.01, "fur shag pelt"), ("combed", "Combed", 0, 1, 0.01, "fur shag pelt"),
    ("skinShadow", "Skin shadow", 0, 1, 0.01, "fur shag pelt"),
    # The body under the fur, worked out from the model (tools/bodymaps.mjs); 0 leaves the fur as it was.
    ("gravity", "Gravity", 0, 1, 0.01, "fur shag curly pelt"), ("bodyVary", "Body variation", 0, 1, 0.01, "fur shag curly pelt"),
    ("bodyAO", "Creases", 0, 1, 0.01, "fur shag curly pelt"), ("bodyCurv", "Edge wear", 0, 1, 0.01, "fur shag curly pelt"),
    ("bodyThick", "Thin parts", 0, 1, 0.01, "fur shag curly pelt"),
]
# What each slider does, in plain words (shown when the mouse rests on it or on its name).
SLIDER_TIPS = {
    "curl": "How wavy each hair is. 0: straight. 1: strongly waved or curled (on wool, the crimp).\nCurl size sets how big each wave is.",
    "density": "How many hairs grow in each patch of skin. Low: thin coat, skin shows dark between hairs.\nHigh: thick, packed coat (chinchilla, sheared beaver).",
    "guard": "The long, coarser top hairs lying over the soft underfur. 0: underfur only, an even plush.\n1: many long guard hairs, as on a fox or a wolf.",
    "soft": "How fine and soft the coat looks. Low: each hair reads crisp and separate, with darker gaps.\nHigh: finer hairs, lighter gaps, a soft, blurry coat.",
    "thick": "How thick each hair is. Low: fine, silky hair. High: coarse, wiry hair.",
    "tipWidth": "How the hair ends. Low: tapers to a sharp point (most animal hair).\nHigh: stays thick to a blunt end (cut or sheared hair).",
    "tip": "Pale tips: the end of each hair turns the Tips colour, as on silver fox or a grizzled coat.\nHigher makes the pale band longer.",
    "angle": "Which way the hair points across the texture (0° right, 90° down), before any groom.\nOn a seamless or groomed model the groom decides the direction instead.",
    "clump": "Hairs gather into locks (wet or tufted look). 0: every hair on its own. 1: big, separate locks\nwith dark gaps between them.",
    "clump2": "Small clumps inside each lock: hairs pair up into fine strands. Higher looks more textured.",
    "stray": "A few hairs that stick out of the flow at odd angles. 0: tidy coat. Higher: messy, flyaway.",
    "depth": "How deep the coat looks: the gaps between locks go dark and each hair darkens toward the skin.\nLow: flat and even. High: deep, layered fur.",
    "lengthVar": "How much hair lengths differ from hair to hair. 0: all the same length, like a clipped pile.\nHigh: long and short hairs mixed, a natural, uneven coat.",
    "curlSize": "How big each wave or curl is. Low: tight, small curls. High: loose, wide waves.",
    "lift": "How far the hair stands up from the skin. 0: lies flat. 1: stands up, fluffy and full.\nCombed flattens it again.",
    "spread": "How much each hair strays from its neighbours' direction. Low: hairs run neatly side by side.\nHigh: they cross and fan out, a rougher coat.",
    "whorls": "Swirls in the flow of the hair, like cowlicks. 0: none. Higher: more and stronger swirls.",
    "patchiness": "",
    "patchy": "Thin and bare patches in the coat. 0: even everywhere. Higher: worn or shedding patches.",
    "opacity": "How solid each hair is. 1: solid. Lower: hairs let light and the colour below through,\nlike very fine, wispy wool.",
    "colourVar": "How much the colour changes from hair to hair and patch to patch. 0: one flat colour.\nHigh: lively mix of lighter and darker hairs.",
    "greys": "Mixes in grey or white hairs among the coloured ones (an older or grizzled coat).",
    "roughness": "Shine of the hair. Low: glossy, with a bright highlight (mink, seal). High: matte (wool, underfur).",
    "groomed": "How kept the coat is. 0: natural, uneven lengths, flyaways and swirls.\n1: brushed and even, like a cared-for coat or a fur garment.",
    "combed": "How flat the hair is combed along its direction. 0: natural lie. 1: smoothed flat and sleek.",
    "skinShadow": "How dark the skin and the roots look between the hairs. Low: light gaps, an airy coat.\nHigh: dark gaps, a deep coat.",
}
del SLIDER_TIPS["patchiness"]
OTHER_TIPS = {
    "fur": "The kind of fur to grow. Each one sets every slider below to match that coat (you can change them after).",
    "colours": "The fur's own colours (with The fur's own chosen):\nCoat: the main colour. Markings: the stripes or spots. Pale: the belly and lighter hairs.\nTips: the colour of the hair ends (see Frosted tips).",
    "marks": "A pattern over the coat in the Markings colour: stripes, tiger stripes, spots, rosettes (leopard)\nor patches (cowhide, calico). None: one coat colour.",
    "mscale": "How big the markings are. Low: many small marks. High: few large ones.",
    "seed": "A different random layout of the same fur: other markings, clumps and swirls, same settings.",
    "matted": "Matted, tangled patches where the hair has felted together, as in a neglected coat.\n0: none.",
    "tiling": "How many times the fur tile repeats across the model's UVs (on a seamless or groomed model,\nhow many tiles of hair detail are spread over it). Higher: smaller hair detail. Changes at once,\nwith no re-bake.",
    "fuzz": "A soft sheen at the edges of the model, where you look across the hair (Painter 2026's Fuzz).\n0: none. Changes at once, with no re-bake.",
    "size": "The size of the baked maps. Higher is sharper hair but slower to bake and load.\nA seamless or groomed fur needs 4096 to look sharp.",
    "auto": "On: every change re-bakes the fur by itself (a quick preview first, then full size).\nOff: changes wait until you press Update.",
    "ungroom": "Throw away this layer's groom (the combed direction) and go back to the plain repeated tile.",
}
BODY_KEYS = ("gravity", "bodyVary", "bodyAO", "bodyCurv", "bodyThick")
BODY_TIPS = {
    "gravity": "Long hair hangs: on the flanks and under the belly it falls toward the ground, more the longer it is.",
    "bodyVary": "Length, thinning and clumps vary in patches laid out on the body in 3D, so they run across UV seams unbroken.",
    "bodyAO": "In creases (armpits, between the legs, under the chin) the fur is shorter, flatter, matted and darker at the root.",
    "bodyCurv": "On high rounded spots (ear rims, paw edges, the nose bridge) the fur wears short and thin; in folds it parts and clumps.",
    "bodyThick": "Thin parts (ears, tail tips) carry sparser, shorter fur.",
}
_dock = None


def _root():
    """The motif-loom folder: next to this file when run from the repository, else remembered."""
    here = os.path.dirname(os.path.abspath(__file__))
    if os.path.exists(os.path.join(here, "fur_bake.mjs")):
        return os.path.dirname(here)
    s = QtCore.QSettings("Motif Loom", "Painter")
    r = s.value("root", "")
    if r and os.path.exists(os.path.join(r, "tools", "fur_bake.mjs")):
        return r
    r = QtWidgets.QFileDialog.getExistingDirectory(ui.get_main_window(), "Where is the motif-loom folder?")
    if r and os.path.exists(os.path.join(r, "tools", "fur_bake.mjs")):
        s.setValue("root", r)
        return r
    raise RuntimeError("Could not find the motif-loom folder (it holds tools/fur_bake.mjs).")


def _node():
    n = shutil.which("node")
    for c in (n, r"C:\Program Files\nodejs\node.exe", "/usr/local/bin/node", "/opt/homebrew/bin/node"):
        if c and os.path.exists(c):
            return c
    raise RuntimeError("Node.js is needed to bake the fur: install it from nodejs.org.")


def _meta_get(uid):
    try:
        return project.Metadata(META).get(f"fur_{uid}")
    except Exception:
        return None


def _meta_set(uid, value):
    try:
        project.Metadata(META).set(f"fur_{uid}", value)
    except Exception:
        pass


LOOKS = [("auto", "Auto (from the fur)"), ("plush", "Plush toy"), ("animal", "Real animal"),
         ("faux", "Faux fur fabric"), ("rug", "Rug pile"), ("custom", "Your own words…")]


def _hex(c):
    return "#%02x%02x%02x" % (c.red(), c.green(), c.blue())


def _draft_key(s):
    """The settings that decide a bake's look, without its size: to tell a draft already shown."""
    return json.dumps({k: v for k, v in s.items() if k not in ("size", "quick")}, sort_keys=True, default=str)


class SliderBox(QtWidgets.QWidget):
    """Every number in the panel: a slider to drag, a box to type an exact value, and a reset
    button that puts back the default (the preset's value), lit only when the value differs.
    value() and setValue() are in the setting's own units."""
    valueChanged = QtCore.Signal(float)
    sliderReleased = QtCore.Signal()

    def __init__(self, lo, hi, step, decimals=2, suffix="", value=None, parent=None):
        super().__init__(parent)
        self.lo, self.step, self._sync, self.default = lo, step, False, value
        self.s = QtWidgets.QSlider(QtCore.Qt.Horizontal)
        self.s.setRange(0, round((hi - lo) / step))
        self.b = QtWidgets.QDoubleSpinBox()
        self.b.setRange(lo, hi)
        self.b.setDecimals(decimals)
        self.b.setSingleStep(step)
        self.b.setSuffix(suffix)
        self.b.setKeyboardTracking(False)          # typing sends the value on Enter or leaving the box
        self.b.setButtonSymbols(QtWidgets.QAbstractSpinBox.NoButtons)
        self.b.setAlignment(QtCore.Qt.AlignRight)
        self.b.setFixedWidth(58)
        row = QtWidgets.QHBoxLayout(self)
        row.setContentsMargins(0, 0, 0, 0)
        self.r = QtWidgets.QToolButton()
        self.r.setText("\u21ba")
        self.r.setAutoRaise(True)
        self.r.setFixedWidth(20)
        self.r.setToolTip("Reset to the default")
        self.r.clicked.connect(self.reset)
        row.addWidget(self.s, 1)
        row.addWidget(self.b)
        row.addWidget(self.r)
        self.s.valueChanged.connect(self._from_slider)
        self.s.sliderReleased.connect(self.sliderReleased.emit)
        self.b.valueChanged.connect(self._from_box)
        if value is not None:
            self.setValue(value)

    def _from_slider(self, v):
        if self._sync:
            return
        self._sync = True
        self.b.setValue(self.lo + v * self.step)
        self._sync = False
        self._lit()
        self.valueChanged.emit(self.value())

    def _from_box(self, x):
        if self._sync:
            return
        self._sync = True
        self.s.setValue(round((x - self.lo) / self.step))
        self._sync = False
        self._lit()
        self.valueChanged.emit(self.value())

    def value(self):
        return self.b.value()

    def setDefault(self, x):
        self.default = x
        self._lit()

    def reset(self):
        if self.default is not None:
            self.setValue(self.default)

    def _lit(self):
        d = self.default
        self.r.setEnabled(d is not None and abs(self.b.value() - d) > self.step * 0.01)

    def setValue(self, x, emit=True):
        self._sync = True
        self.b.setValue(x)
        self.s.setValue(round((self.b.value() - self.lo) / self.step))
        self._sync = False
        self._lit()
        if emit:
            self.valueChanged.emit(self.value())

    def isSliderDown(self):
        return self.s.isSliderDown()


class _WheelGuard(QtCore.QObject):
    """Wheel over an unfocused control: scroll the list it sits in instead."""
    def __init__(self, scroll):
        super().__init__(scroll)
        self.scroll = scroll

    def eventFilter(self, obj, ev):
        if ev.type() == QtCore.QEvent.Wheel and not obj.hasFocus():
            bar = self.scroll.verticalScrollBar()
            bar.setValue(bar.value() - ev.angleDelta().y() // 2)
            return True
        return False


class FurPanel(QtWidgets.QWidget):
    def __init__(self):
        super().__init__()
        self.setObjectName("MotifLoomFur")
        self.setWindowTitle("Motif Loom Fur")
        self.presets, self.layer_uid, self.srv, self.busy, self.queued, self.req_id = {}, None, None, None, None, 0
        self.buf, self.want_quick, self.make_new = b"", False, False
        # One folder and one set of texture resources per fur layer: later bakes overwrite the files
        # and reload those resources, so the project does not fill up with a new set per change.
        self.folders, self.res, self.pending_reload = {}, {}, None
        # Grooming: the groom folder this layer follows (None for the plain tiling coat), and a
        # watcher that bakes when the groom view sends a new groom.
        self.groom, self.groom_bake = None, None
        self.watcher = QtCore.QFileSystemWatcher(self)
        self.watcher.directoryChanged.connect(self.groom_changed)
        self.timer = QtCore.QTimer(self, singleShot=True, interval=120)
        self.timer.timeout.connect(lambda: self.bake())
        # Painting the groom in Painter: re-bake a moment after the painting stops.
        self.paint_timer = QtCore.QTimer(self, singleShot=True, interval=700)
        self.paint_timer.timeout.connect(lambda: self.painted_changed(quiet=True))   # speaks only if something changed
        self.below_timer = QtCore.QTimer(self, singleShot=True, interval=1200)
        self.below_timer.timeout.connect(lambda: self.read_below(quiet=True))
        self.painted_hash = None
        self.paint_full = False          # after a painting: a quick preview first, then the full bake
        try:
            self.toast = _Toast()
        except Exception:
            self.toast = None
        # Painter does not always say when a stroke lands (its texture events stop for channels
        # nothing displays), so a stroke ending on the 3D or 2D view also counts. Each check is one
        # 512 px export; the texture events that export itself causes are ignored.
        self.ignore_until = 0.0
        try:
            self.strokes = _StrokeWatch(self.stroke_ended)
        except Exception:
            self.strokes = None
        try:
            import substance_painter.event as spe
            for cls, cb in ((spe.TextureStateEvent, self.texture_changed), (spe.LayerStacksModelDataChanged, self.stack_changed)):
                spe.DISPATCHER.connect_strong(cls, cb)
                _HOOKS.append((cls, cb))
        except Exception:
            pass
        lay = QtWidgets.QVBoxLayout(self)
        form = QtWidgets.QFormLayout()
        lay.addLayout(form)
        self.fur = QtWidgets.QComboBox()
        form.addRow("1. Fur", self.fur)
        self.fur.setToolTip(OTHER_TIPS["fur"])
        form.labelForField(self.fur).setToolTip(OTHER_TIPS["fur"])
        self.hint = QtWidgets.QLabel(wordWrap=True)
        self.hint.setStyleSheet("color: #999;")
        lay.addWidget(self.hint)
        # 2. Colour: your own painted base colour, or the fur's colours and markings.
        crow2 = QtWidgets.QHBoxLayout()
        self.mine = QtWidgets.QRadioButton("My base colour", checked=True)
        self.mine.setToolTip("The fur grows in the Base color you painted on your own layers.")
        self.own = QtWidgets.QRadioButton("The fur's own")
        self.own.setToolTip("The fur's own colours and markings (stripes, spots), set under More settings.")
        crow2.addWidget(self.mine)
        crow2.addWidget(self.own)
        crow2.addStretch(1)
        form.addRow("2. Colour", crow2)
        self.mine.toggled.connect(self.mode_changed)
        # 3. Grow / Update
        btns = QtWidgets.QHBoxLayout()
        self.new_btn = QtWidgets.QPushButton("Grow fur")
        self.new_btn.setToolTip("Adds a new fur layer on top of this texture set.")
        self.new_btn.setMinimumHeight(30)
        self.new_btn.clicked.connect(lambda: self.bake(new=True))
        self.upd_btn = QtWidgets.QPushButton("Update")
        self.upd_btn.setMinimumHeight(30)
        self.upd_btn.clicked.connect(self.update_clicked)
        self.upd_btn.setToolTip("Press after painting: the fur picks up your base colour and painted masks.")
        btns.addWidget(self.new_btn)
        btns.addWidget(self.upd_btn)
        form.addRow("3.", btns)
        # 4. Make realistic: an AI finishing pass (MiniMax H3 in a local ComfyUI) on the baked colour.
        rrow = QtWidgets.QHBoxLayout()
        self.real_btn = QtWidgets.QPushButton("Make realistic (AI)")
        self.real_btn.setToolTip("Press when the groom is done: a local AI (MiniMax H3 in ComfyUI) turns the full-size bake's\n"
                                 "colour into a photo of real hair, with its broad colour pulled back to this fur's own colours\n"
                                 "and markings. Normal, Height and the rest stay as baked. It never runs by itself: a new bake\n"
                                 "shows the plain colour again until you press it. About 1.5 min at 4096; ComfyUI is started\n"
                                 "for you if it is not running.")
        self.real_btn.clicked.connect(self.realistic_clicked)
        self.real_on, self.ai_waiting = False, False
        self.real_amt = SliderBox(0, 1, 0.05, 2, value=1.0)
        self.real_amt.setToolTip("Realism: 0 = the plain bake, 1 = the AI's real hair in this fur's colours.\n"
                                 "Changes the realistic colour at once; it does not run the AI again.")
        self.real_amt.valueChanged.connect(lambda _v: None if self.real_amt.isSliderDown() else self.real_timer.start())
        self.rest, self.rest_timer = None, QtCore.QTimer(self, singleShot=True, interval=1500)
        self.rest_timer.timeout.connect(self.apply_rest)
        self.real_timer = QtCore.QTimer(self, singleShot=True, interval=400)
        self.real_amt.sliderReleased.connect(lambda: self.real_timer.start())
        self.real_timer.timeout.connect(lambda: self.real_on and self.ai_proc is None and self.make_realistic())
        rrow.addWidget(self.real_btn)
        rrow.addWidget(self.real_amt, 1)
        form.addRow("4.", rrow)
        # What the fur is on, so the AI makes the right kind of real: a plush toy, an animal, ...
        lrow = QtWidgets.QHBoxLayout()
        self.look = QtWidgets.QComboBox()
        for key, label in LOOKS:
            self.look.addItem(label, key)
        self.look.setToolTip("What the AI should make the fur look like. Auto: an animal's coat for the animal presets,\n"
                             "faux fur fabric for the rest. Pick Plush toy for a teddy or any stuffed toy, whatever its pattern.")
        self.look_text = QtWidgets.QLineEdit(placeholderText="e.g. a worn vintage teddy bear's mohair")
        self.look_text.hide()
        lrow.addWidget(self.look)
        lrow.addWidget(self.look_text, 1)
        form.addRow("Looks like", lrow)
        try:
            saved = project.Metadata(META).get("look") if project.is_open() else None
        except Exception:
            saved = None
        if saved:
            i = self.look.findData(saved.get("look"))
            self.look.setCurrentIndex(max(0, i))
            self.look_text.setText(saved.get("describe", ""))
        self.look_text.setVisible(self.look.currentData() == "custom")
        self.look.currentIndexChanged.connect(self.look_changed)
        self.look_text.editingFinished.connect(self.look_changed)
        self.ai_proc, self.ai_again = None, False
        # Optional grooming
        gb = QtWidgets.QHBoxLayout()
        self.groom_btn = QtWidgets.QPushButton("Comb direction…")
        self.groom_btn.setToolTip("Comb the direction of the fur on the model, in the browser. Bake to Painter there sends it back.")
        self.groom_btn.clicked.connect(self.open_groom)
        self.paint_btn = QtWidgets.QPushButton("Paint length / density")
        self.paint_btn.setToolTip("Adds layers whose masks you paint white where the fur is longer, shorter, thinner, "
                                  "clumped or fluffed. Then press Update.")
        self.paint_btn.clicked.connect(self.paint_groom)
        gb.addWidget(self.groom_btn)
        gb.addWidget(self.paint_btn)
        form.addRow("Optional", gb)
        self.busy_bar = QtWidgets.QProgressBar()
        self.busy_bar.setRange(0, 0)         # moving bar: working
        self.busy_bar.setMaximumHeight(6)
        self.busy_bar.setTextVisible(False)
        self.busy_bar.hide()
        lay.addWidget(self.busy_bar)
        self.status = QtWidgets.QLabel(wordWrap=True)
        lay.addWidget(self.status)
        # Everything else, folded away.
        self.more_btn = QtWidgets.QToolButton(text="More settings", checkable=True)
        self.more_btn.setToolButtonStyle(QtCore.Qt.ToolButtonTextBesideIcon)
        self.more_btn.setArrowType(QtCore.Qt.RightArrow)
        self.more_btn.setStyleSheet("QToolButton { border: none; }")
        lay.addWidget(self.more_btn)
        self.more = QtWidgets.QWidget()
        more_lay = QtWidgets.QVBoxLayout(self.more)
        more_lay.setContentsMargins(0, 0, 0, 0)
        # More settings scroll inside the panel, so the dock can be any height (it has 30+ rows).
        self.more_scroll = QtWidgets.QScrollArea(widgetResizable=True)
        self.more_scroll.setFrameShape(QtWidgets.QFrame.NoFrame)
        self.more_scroll.setHorizontalScrollBarPolicy(QtCore.Qt.ScrollBarAlwaysOff)
        self.more_scroll.setMinimumHeight(160)
        self.more_scroll.setWidget(self.more)
        lay.addWidget(self.more_scroll, 100)    # takes the room the stretch below would
        self.more_scroll.hide()
        self.more_btn.toggled.connect(lambda on: (self.more_scroll.setVisible(on), self.more_btn.setArrowType(
            QtCore.Qt.DownArrow if on else QtCore.Qt.RightArrow)))
        form2 = QtWidgets.QFormLayout()
        more_lay.addLayout(form2)
        self.sliders = {}
        for key, label, lo, hi, step, types in SLIDERS:
            s = SliderBox(lo, hi, step, 0 if step >= 1 else (3 if step < 0.01 else 2), "°" if key == "angle" else "")
            v, w = None, s
            form2.addRow(label, w)
            self.sliders[key] = (s, v, lo, step, types, form2.labelForField(w), w)
            s.valueChanged.connect(lambda _=0, k=key: self.slider_moved(k))
            s.sliderReleased.connect(lambda: self.changed())
            if key in SLIDER_TIPS:
                s.setToolTip(SLIDER_TIPS[key])
                form2.labelForField(w).setToolTip(SLIDER_TIPS[key])
            if key in BODY_TIPS:
                s.setToolTip(BODY_TIPS[key] + "\nWorks on the model's own layout (turns Seamless on).")
                form2.labelForField(w).setToolTip(s.toolTip())
                if key == BODY_KEYS[0]:
                    head = QtWidgets.QLabel("Body (from the model)")
                    head.setStyleSheet("color: #9a968e; margin-top: 8px;")
                    form2.insertRow(form2.rowCount() - 1, head)
        # Length in real millimetres: turned into the fur's own length (a share of one fur tile) from
        # how big a tile is on the model, so it stays the same however the fur is tiled or groomed.
        # The 0..1 length (puff) is kept, hidden, for layers made before.
        self.length_mm = SliderBox(0.5, 200, 0.5, 1, " mm")
        self.length_mm.setToolTip("How long the hair is on the model, in millimetres (the longest hairs: guard hairs, or the locks).")
        self.length_mm.valueChanged.connect(lambda _=0: self.changed(quick=self.length_mm.isSliderDown()))
        self.length_mm.sliderReleased.connect(lambda: self.changed())
        form2.insertRow(0, "Length", self.length_mm)
        form2.labelForField(self.length_mm).setToolTip(self.length_mm.toolTip())
        s0, *_rest = self.sliders["puff"]
        self.sliders["puff"][5].setVisible(False)
        self.sliders["puff"][6].setVisible(False)
        self.model_h = SliderBox(0, 600, 1, 0, " cm")
        self.model_h.setToolTip("How tall the model is, so the fur is its real size on it.\n0: worked out from the model's units.\n"
                                "Animal furs take their real hair length (a cat's 25 mm) once this is set; at 0 they keep\n"
                                "the length they were made with, in proportion to the model, since models are often built\n"
                                "bigger or smaller than life.")
        self.model_h.setDefault(0)
        self.model_h.valueChanged.connect(lambda _=0: None if self.model_h.isSliderDown() else self.model_height_changed())
        self.model_h.sliderReleased.connect(self.model_height_changed)
        form2.insertRow(1, "Model height", self.model_h)
        form2.labelForField(self.model_h).setToolTip(self.model_h.toolTip())
        self.mesh_infos = {}
        self.colours = {}
        crow = QtWidgets.QHBoxLayout()
        for key, label in (("coat", "Coat"), ("marks", "Markings"), ("pale", "Pale"), ("tipColour", "Tips")):
            b = QtWidgets.QPushButton(label)
            b.clicked.connect(lambda _=0, k=key: self.pick(k))
            crow.addWidget(b)
            self.colours[key] = [b, "#888888"]
        form2.addRow("Colours", crow)
        form2.labelForField(crow).setToolTip(OTHER_TIPS["colours"])
        for k in self.colours:
            self.colours[k][0].setToolTip(OTHER_TIPS["colours"])
        self.colour_rows = [form2.labelForField(crow)]
        self.marks = QtWidgets.QComboBox()
        for k, t in MARKINGS:
            self.marks.addItem(t, k)
        self.marks.currentIndexChanged.connect(lambda _=0: self.changed())
        form2.addRow("Markings", self.marks)
        def num(w, live=False):
            # dragging gives quick drafts, letting go or typing a value the full bake
            if live:
                w.valueChanged.connect(lambda _=0: self.live())
            else:
                w.valueChanged.connect(lambda _=0: self.changed(quick=w.isSliderDown()))
                w.sliderReleased.connect(lambda: self.changed())
            return w
        self.mscale = num(SliderBox(1, 12, 1, 0, value=3))
        form2.addRow("Marking size", self.mscale)
        self.mangle = num(SliderBox(0, 179, 1, 0, "°", value=0))
        self.mangle.setToolTip("Turns the markings across the UVs. Tiger stripes turn to any angle; the other markings "
                               "turn in quarter turns (0° or 90°). On a tiger the stripes run round the body.")
        form2.addRow("Markings angle", self.mangle)
        self.mfollow = QtWidgets.QCheckBox("Stripes follow the hair", checked=False)
        self.mfollow.setToolTip("On a groomed model, the markings are laid across the hair everywhere, so stripes turn\n"
                                "into rings where the hair runs down a leg, and carry on over UV seams. Markings angle\n"
                                "then tilts them (90° is straight across the hair). Groom… and Bake to Painter once first.")
        self.mfollow.toggled.connect(lambda _=0: self.changed())
        form2.addRow("", self.mfollow)
        self.mfollow.setVisible(False)
        self.seed = num(SliderBox(1, 999, 1, 0, value=1))
        form2.addRow("Seed", self.seed)
        for w, k in ((self.marks, "marks"), (self.mscale, "mscale"), (self.seed, "seed")):
            w.setToolTip(OTHER_TIPS[k])
            form2.labelForField(w).setToolTip(OTHER_TIPS[k])
        form2.labelForField(self.mangle).setToolTip(self.mangle.toolTip())
        self.colour_rows += [form2.labelForField(w) for w in (self.marks, self.mscale, self.mangle, self.seed)]
        self.colour_rows += [self.marks, self.mscale, self.mangle, self.seed] + [self.colours[k][0] for k in self.colours]
        self.matted = num(SliderBox(0, 1, 0.01, value=0))
        form2.addRow("Matting", self.matted)
        self.matted.setToolTip(OTHER_TIPS["matted"])
        form2.labelForField(self.matted).setToolTip(OTHER_TIPS["matted"])
        # Live controls: no re-bake.
        self.tiling = num(SliderBox(0.25, 32, 0.25, value=1), live=True)
        form2.addRow("Tiling", self.tiling)
        self.tiling.setToolTip(OTHER_TIPS["tiling"])
        form2.labelForField(self.tiling).setToolTip(OTHER_TIPS["tiling"])
        self.seamless = QtWidgets.QCheckBox("Seamless on the model", checked=True)
        self.seamless.setToolTip("Comb the coat over the model (nose to tail, down the legs) instead of repeating a flat\n"
                                 "tile over the UVs, so the hair lies the same way on both sides of every UV seam and\n"
                                 "the seams are joined. One map over the whole model (Resolution goes to 4096).\n"
                                 "Groom… takes over from it when you comb the fur yourself.")
        self.seamless.toggled.connect(self.seamless_toggled)
        form2.addRow("", self.seamless)
        self.fuzz = num(SliderBox(0, 1, 0.01, value=0.85), live=True)
        form2.addRow("Fuzz", self.fuzz)
        self.fuzz.setToolTip(OTHER_TIPS["fuzz"])
        form2.labelForField(self.fuzz).setToolTip(OTHER_TIPS["fuzz"])
        self.size = QtWidgets.QComboBox()
        for s in ("1024", "2048", "4096"):
            self.size.addItem(s)
        self.size.setCurrentText("2048")
        form2.addRow("Resolution", self.size)
        self.size.setToolTip(OTHER_TIPS["size"])
        form2.labelForField(self.size).setToolTip(OTHER_TIPS["size"])
        self.auto = QtWidgets.QCheckBox("Re-bake as I change these settings", checked=True)
        self.auto.setToolTip(OTHER_TIPS["auto"])
        more_lay.addWidget(self.auto)
        mb = QtWidgets.QHBoxLayout()
        self.edit_btn = QtWidgets.QPushButton("Edit selected")
        self.edit_btn.setToolTip("Work on the fur layer selected in the layer stack (Update does this by itself).")
        self.edit_btn.clicked.connect(self.edit_selected)
        self.ungroom_btn = QtWidgets.QPushButton("Remove groom")
        self.ungroom_btn.clicked.connect(self.remove_groom)
        self.ungroom_btn.setEnabled(False)
        self.ungroom_btn.setToolTip(OTHER_TIPS["ungroom"])
        self.reset_btn = QtWidgets.QPushButton("Reset fur")
        self.reset_btn.setToolTip("Put every setting back to this fur's preset: sliders, colours, markings,\n"
                                  "seed, matting and fuzz (the groom, tiling and resolution stay).")
        self.reset_btn.clicked.connect(self.reset_fur)
        mb.addWidget(self.reset_btn)
        # My furs: save the fur as it is now, under a name, for any project (data/my_furs.json).
        self.my_btn = QtWidgets.QToolButton(text="My furs ▾")
        self.my_btn.setPopupMode(QtWidgets.QToolButton.InstantPopup)
        self.my_btn.setToolTip("Save this fur as it is (sliders, length, colours, markings, seed, matting, fuzz)\n"
                               "under a name. Saved furs are listed under MY FURS in the Fur list, in every project,\n"
                               "and Reset fur goes back to the saved values. Rename or delete them here.")
        my_menu = QtWidgets.QMenu(self.my_btn)
        my_menu.addAction("Save fur as…", self.save_my_fur)
        self.my_rename = my_menu.addAction("Rename this saved fur…", self.rename_my_fur)
        self.my_delete = my_menu.addAction("Delete this saved fur", self.delete_my_fur)
        my_menu.aboutToShow.connect(self._my_menu_state)
        self.my_btn.setMenu(my_menu)
        mb.addWidget(self.my_btn)
        mb.addWidget(self.edit_btn)
        mb.addWidget(self.ungroom_btn)
        more_lay.addLayout(mb)
        # Internal switch behind "My base colour" (kept as a checkbox the rest of the code reads).
        self.below = QtWidgets.QCheckBox()
        self.below.toggled.connect(self.below_toggled)
        self.below.toggled.connect(lambda _=0: self._sync_mode())
        self.below.hide()
        lay.addStretch(1)
        # The wheel over More settings scrolls the list; it only moves a slider, box or menu that
        # has been clicked first (otherwise scrolling would change settings on the way down).
        self.wheel_guard = _WheelGuard(self.more_scroll)
        for w in self.more.findChildren(QtWidgets.QWidget):
            if isinstance(w, (QtWidgets.QAbstractSlider, QtWidgets.QAbstractSpinBox, QtWidgets.QComboBox)):
                w.setFocusPolicy(QtCore.Qt.StrongFocus)
                w.installEventFilter(self.wheel_guard)
        self.loading = True
        self.load_presets()
        self.fur.currentIndexChanged.connect(self.preset_changed)
        self.loading = False
        self._show_colour_rows()

    # -- settings ---------------------------------------------------------------------------
    def load_presets(self):
        try:
            out = QtCore.QProcess()
            out.setWorkingDirectory(os.path.join(_root(), "tools"))
            out.start(_node(), ["fur_bake.mjs", "--list"])
            out.waitForFinished(30000)
            self.presets = json.loads(bytes(out.readAllStandardOutput()).decode("utf-8"))
        except Exception as e:
            self.status.setText(f"Could not list the furs: {e}")
            return
        self.fur.clear()
        last = None
        for k, p in self.presets.items():
            g = p.get("sub") or ("Animal furs" if p["group"] == "animal" else "Fur")
            if g != last:
                if last is not None:
                    self.fur.insertSeparator(self.fur.count())
                if p["group"] == "animal":
                    # a family header: shown, not pickable
                    self.fur.addItem(g.upper(), None)
                    it = self.fur.model().item(self.fur.count() - 1)
                    if it is not None:
                        it.setEnabled(False)
            last = g
            self.fur.addItem(("    " if p["group"] == "animal" else "") + p["label"], k)
        self._add_my_furs()
        self.preset_changed()

    # -- my furs (saved by name, for any project) -------------------------------------------------
    def _my_path(self):
        return os.path.join(_root(), "data", "my_furs.json")

    def read_my_furs(self):
        try:
            with open(self._my_path(), encoding="utf-8") as f:
                d = json.load(f)
            return [e for e in (d.get("furs") or []) if isinstance(e, dict) and e.get("id") and e.get("settings")]
        except Exception:
            return []

    def write_my_furs(self, furs):
        path = self._my_path()
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"kind": "motif-loom-my-furs", "version": 1, "furs": furs}, f, indent=1)
        os.replace(tmp, path)

    def _my_preset(self, e):
        """A saved fur as a preset: its base fur with the saved settings as its own."""
        b = self.presets.get(e.get("base")) or next((p for p in self.presets.values() if not p.get("my")), {})
        s = e["settings"]
        g = {**(b.get("ground") or {}), **(s.get("ground") or {})}
        g.pop("lengthMM", None)
        # The saved length: real millimetres if the model's height was set when it was saved (and
        # is set here); otherwise in proportion to the model, as saved.
        g["mm"] = (s.get("ground") or {}).get("lengthMM") if s.get("modelHeight") else None
        cols = (s.get("colours") or b.get("palette") or ["#888888"] * 3)[:3]
        return {**b, "label": e["name"], "group": "my", "sub": "My furs", "ground": g, "palette": cols + [cols[0]],
                "markings": s.get("markings") or "none", "markScale": s.get("markScale", 3), "my": e,
                "hint": f"Your saved fur, made from {b.get('label', '').strip() or 'a fur'}{(', saved ' + e['saved']) if e.get('saved') else ''}."}

    def _add_my_furs(self):
        for k in [k for k in self.presets if k.startswith("my:")]:
            del self.presets[k]
        furs = self.read_my_furs()
        if not furs:
            return
        self.fur.insertSeparator(self.fur.count())
        self.fur.addItem("MY FURS", None)
        it = self.fur.model().item(self.fur.count() - 1)
        if it is not None:
            it.setEnabled(False)
        for e in sorted(furs, key=lambda e: e["name"].lower()):
            k = "my:" + e["id"]
            self.presets[k] = self._my_preset(e)
            self.fur.addItem("    " + e["name"], k)

    def _refill_furs(self, select):
        """The Fur list again (after a save, rename or delete), on `select`, without a bake."""
        self.fur.blockSignals(True)
        h = self.fur.findText("MY FURS")
        if h >= 0:
            start = h - 1 if h > 0 and self.fur.itemData(h - 1) is None and not self.fur.itemText(h - 1) else h
            while self.fur.count() > start:
                self.fur.removeItem(self.fur.count() - 1)
        self._add_my_furs()
        i = self.fur.findData(select)
        if i >= 0:
            self.fur.setCurrentIndex(i)
        self.fur.blockSignals(False)

    def _my_menu_state(self):
        mine = (self.fur.currentData() or "").startswith("my:")
        self.my_rename.setEnabled(mine)
        self.my_delete.setEnabled(mine)

    def _base_key(self):
        k = self.fur.currentData()
        p = self.presets.get(k) or {}
        return p["my"].get("base") if p.get("my") else k

    def save_my_fur(self):
        cur = self.presets.get(self.fur.currentData()) or {}
        name, ok = QtWidgets.QInputDialog.getText(self, "Save fur", "Name for this fur:",
                                                  text=cur["label"].strip() if cur.get("my") else "")
        name = (name or "").strip()
        if not ok or not name:
            return
        s = self.settings()
        keep = {k: s[k] for k in ("ground", "colours", "markings", "markScale", "markAngle", "seed", "matted", "fuzz", "modelHeight") if k in s}
        furs = self.read_my_furs()
        same = next((e for e in furs if e["name"].lower() == name.lower()), None)
        if same is not None:
            if QtWidgets.QMessageBox.question(self, "Save fur", f"Replace your saved fur “{same['name']}”?") != QtWidgets.QMessageBox.Yes:
                return
            e = same
        else:
            import uuid
            e = {"id": uuid.uuid4().hex[:10]}
            furs.append(e)
        e.update(name=name, base=s["preset"], saved=time.strftime("%Y-%m-%d"), settings=keep)
        try:
            self.write_my_furs(furs)
        except Exception as ex:
            self.status.setText(f"Could not save the fur: {ex}")
            return
        self._refill_furs("my:" + e["id"])
        p = self.presets["my:" + e["id"]]
        self.hint.setText(p["hint"])
        self._my_defaults(p)
        self.status.setText(f"Saved “{name}”: it is under MY FURS in the Fur list, in every project.")

    def rename_my_fur(self):
        k = self.fur.currentData() or ""
        furs = self.read_my_furs()
        e = next((x for x in furs if "my:" + x["id"] == k), None)
        if e is None:
            return
        name, ok = QtWidgets.QInputDialog.getText(self, "Rename fur", "New name:", text=e["name"])
        name = (name or "").strip()
        if not ok or not name or name == e["name"]:
            return
        if any(x is not e and x["name"].lower() == name.lower() for x in furs):
            self.status.setText(f"You already have a saved fur called “{name}”.")
            return
        e["name"] = name
        self.write_my_furs(furs)
        self._refill_furs(k)
        self.status.setText(f"Renamed to “{name}”.")

    def delete_my_fur(self):
        k = self.fur.currentData() or ""
        furs = self.read_my_furs()
        e = next((x for x in furs if "my:" + x["id"] == k), None)
        if e is None:
            return
        if QtWidgets.QMessageBox.question(self, "Delete fur", f"Delete your saved fur “{e['name']}”?\n"
                                          "Layers made with it keep their settings.") != QtWidgets.QMessageBox.Yes:
            return
        base = e.get("base")
        self.write_my_furs([x for x in furs if x is not e])
        self._refill_furs(base)            # the layer keeps its values; the list shows the fur it came from
        self.status.setText(f"Deleted “{e['name']}”. This layer keeps its settings.")

    def _my_defaults(self, p):
        """What Reset goes back to for the seed, matting, fuzz and markings angle: a saved fur's own
        values, else the panel's usual ones (the values themselves are left as they are)."""
        if not hasattr(self, "_orig_defaults"):
            self._orig_defaults = {w: w.default for w in (self.mangle, self.seed, self.matted, self.fuzz)}
        s = (p.get("my") or {}).get("settings") or {}
        for w, key in ((self.mangle, "markAngle"), (self.seed, "seed"), (self.matted, "matted"), (self.fuzz, "fuzz")):
            w.setDefault(s[key] if p.get("my") and key in s else self._orig_defaults[w])

    def preset_changed(self):
        k = self.fur.currentData()
        p = self.presets.get(k)
        if not p:
            return
        was, self.loading = self.loading, True
        g, t = p["ground"], p["type"]
        defaults = {"puff": 0.6, "curl": 0.3, "density": 1, "guard": 0.4 if t == "fur" else 0, "thick": 1, "soft": 0.6,
                    "tipWidth": {"shag": 1, "curly": 0.3}.get(t, 0.4), "tip": 0, "angle": 90,
                    "clump": 0.5, "clump2": 0.5, "stray": 0.03, "depth": 0.5,
                    "lengthVar": 0.35, "curlSize": 1, "lift": 0, "spread": 0.3, "whorls": 0, "patchy": 0,
                    "opacity": 1, "colourVar": 0.25, "greys": 0, "groomed": 0, "combed": 0, "skinShadow": 0.5,
                    "gravity": 0, "bodyVary": 0, "bodyAO": 0, "bodyCurv": 0, "bodyThick": 0,
                    "roughness": {"shag": 0.85, "curly": 0.8}.get(t, round(0.66 + 0.14 * g.get("soft", 0.6), 2))}
        for key, (s, v, lo, step, types, lab, w) in self.sliders.items():
            val = g.get(key, defaults[key])
            s.setDefault(val)
            s.setValue(val)
            # Every fur has every setting (each fur engine reads them all; their defaults keep a coat as made).
            # Length is set in millimetres (the row above); its 0..1 value stays hidden.
            show = key != "puff"
            lab.setVisible(show)
            w.setVisible(show)
            self._show(key)
        self.sliders["curl"][5].setText("Crimp" if t == "curly" else "Curl")
        # The real length of this coat (animal furs have one, from hair measurements), but only
        # once Model height says how big the model really is: models are often built at another
        # scale (a cat 1 m tall), where real hair comes out far too short and the fur turns lumpy.
        # Until then the fur keeps the length it was made with, in proportion to the model.
        real = g.get("mm") and self.model_h.value() > 0
        mm = float(g["mm"]) if real else round(self.puff_to_mm(g.get("puff", defaults["puff"])), 1)
        self.kept_puff = None
        self.length_mm.setDefault(mm)
        self.length_mm.setValue(mm)
        pal = p["palette"]
        for key, c in zip(("coat", "marks", "pale"), pal):
            self.set_colour(key, c)
        self.set_colour("tipColour", g.get("tipColour", "#f2eee4"))
        # The animal furs bring their markings (a leopard its rosettes); the others keep yours.
        if p["group"] in ("animal", "my") and not (self.groom or {}).get("below"):
            self.marks.setCurrentIndex(max(0, self.marks.findData(p.get("markings") or "none")))
            self.mscale.setDefault(int(p.get("markScale") or 3))
            self.mscale.setValue(int(p.get("markScale") or 3))
        self._my_defaults(p)
        if p.get("my"):
            ms = p["my"]["settings"]
            for w, key in ((self.mangle, "markAngle"), (self.seed, "seed"), (self.matted, "matted"), (self.fuzz, "fuzz")):
                if key in ms:
                    w.setValue(ms[key])
        self.hint.setText(p.get("hint", ""))
        self.loading = was
        self.changed()

    def reset_fur(self):
        p = self.presets.get(self.fur.currentData())
        if not p:
            return
        was, self.loading = self.loading, True
        for w in (self.mangle, self.seed, self.matted, self.fuzz):
            w.reset()
        if p["group"] in ("animal", "my"):
            self.marks.setCurrentIndex(max(0, self.marks.findData(p.get("markings") or "none")))
        self.loading = was
        self.preset_changed()           # sliders, colours, tips, markings and size; then one bake
        self.status.setText(f"{p['label']}: back to the preset.")

    def _show(self, key):
        pass            # the value box beside each slider shows the value

    def set_colour(self, key, hexc):
        b = self.colours[key][0]
        self.colours[key][1] = hexc
        q = QtGui.QColor(hexc)
        fg = "#000" if q.lightness() > 140 else "#fff"
        b.setStyleSheet(f"background: {hexc}; color: {fg};")

    def pick(self, key):
        c = QtWidgets.QColorDialog.getColor(QtGui.QColor(self.colours[key][1]), self, "Fur colour")
        if c.isValid():
            self.set_colour(key, _hex(c))
            self.changed()

    # -- real sizes --------------------------------------------------------------------------
    # Each fur engine sets its longest hairs to (a + b * puff) of one fur tile.
    def _len_ab(self):
        p = self.presets.get(self.fur.currentData()) or {}
        t, pelt = p.get("type", "fur"), bool((p.get("ground") or {}).get("pelt"))
        if pelt:
            return 0.015, 0.13
        return {"shag": (0.035, 0.11), "curly": (0.05, 0.13)}.get(t, (0.012 * 1.55, 0.09 * 1.55))   # fur: its guard hairs

    def tile_mm(self, s=None):
        """How long one tile of fur is on the model, in mm (its layout's size over the tiles)."""
        info = self.mesh_info()
        if not info or not info.get("cmPerUV"):
            return 300.0                                       # unknown: the nominal 30 cm tile
        if s is not None:
            tiles = (s.get("groom") or {}).get("T") or (max(1, round(s.get("tiling", 1))) if s.get("seamless") else s.get("tiling", 1))
        elif self.groom:
            tiles = self.groom.get("T") or max(1, round(self.tiling.value()))
        else:
            tiles = self.tiling.value()
        return info["cmPerUV"] * 10.0 / max(0.05, float(tiles))

    def mm_to_puff(self, mm, s=None):
        a, b = self._len_ab()
        return max(-0.9 * a / b, min(3.0, (mm / self.tile_mm(s) - a) / b))

    def puff_to_mm(self, puff, s=None):
        a, b = self._len_ab()
        return max(0.5, (a + b * puff) * self.tile_mm(s))

    def mesh_info(self):
        """The model's real size per unit of its UV layout, measured once per texture set and height."""
        try:
            if not project.is_open():
                return None
            fill = self.layer()
            tset = str((fill.get_stack() if fill is not None else ts.get_active_stack()).material().name())
        except Exception:
            return None
        key = (project.file_path() or project.name() or "", tset, int(self.model_h.value()))
        if key in self.mesh_infos:
            return self.mesh_infos[key]
        info = None
        try:
            obj = os.path.join(self.groom["dir"], "mesh.obj") if self.groom and self.groom.get("dir") else ""
            if not obj or not os.path.exists(obj):
                name = "".join(ch if ch.isalnum() or ch in "-_" else "_" for ch in os.path.splitext(os.path.basename(project.file_path() or project.name() or "project"))[0])[:50]
                d = os.path.join(_root(), "exports", "_painter_fur", "meshinfo", f"{name}_{tset}")
                os.makedirs(d, exist_ok=True)
                obj = os.path.join(d, "mesh.obj")
                if not os.path.exists(obj):
                    import substance_painter.export as ex
                    opt = ex.MeshExportOption.BaseMesh if ex.scene_is_triangulated() else ex.MeshExportOption.TriangulatedMesh
                    ex.export_mesh(obj, opt)
            import subprocess
            out = subprocess.run([_node(), os.path.join(_root(), "tools", "fur_bake.mjs"), "--meshinfo", obj, tset, str(int(self.model_h.value()))],
                                 capture_output=True, text=True, timeout=60, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            info = json.loads(out.stdout)
        except Exception as e:
            self.status.setText(f"Could not measure the model for real sizes: {e}")
        self.mesh_infos[key] = info
        return info

    def model_height_changed(self):
        if self.loading:
            return
        mm = self.length_mm.value()          # keep the hair its length in mm
        # A coat with a real hair length, still at its starting length: now the model's size is
        # known, it takes its real length (and that becomes what Reset goes back to).
        g = (self.presets.get(self.fur.currentData()) or {}).get("ground") or {}
        if g.get("mm") and self.model_h.value() > 0 and abs(mm - self.length_mm.default) < 0.05:
            mm = float(g["mm"])
            self.length_mm.setDefault(mm)
        self.mesh_infos.clear()
        info = self.mesh_info()
        if info:
            self.status.setText(f"The model reads as {info.get('modelCm', 0) / 100:.2f} m tall; one tile of fur is {self.tile_mm() / 10:.1f} cm.")
        self.length_mm.setValue(mm, emit=False)
        self.changed()

    def settings(self):
        g = {}
        for key, (s, v, lo, step, types, *_ ) in self.sliders.items():
            g[key] = round(s.value(), 4)
        g["lengthMM"] = round(self.length_mm.value(), 2)
        g["puff"] = round(self.mm_to_puff(g["lengthMM"]), 4)
        kp = getattr(self, "kept_puff", None)
        if kp and abs(kp[0] - g["lengthMM"]) < 1e-6 and abs(kp[2] - self.tile_mm()) < 1e-6:
            g["puff"] = kp[1]                 # an older layer, its length untouched: exactly as it was
        g["tipColour"] = self.colours["tipColour"][1]
        c = [self.colours[k][1] for k in ("coat", "marks", "pale")]
        mine = (self.presets.get(self.fur.currentData()) or {}).get("my")
        return {"preset": self._base_key(), **({"myFur": mine["id"]} if mine else {}), "size": int(self.size.currentText()), "ground": g,
                "colours": c + [c[0]], "markings": self.marks.currentData(), "markScale": int(self.mscale.value()), "markAngle": int(self.mangle.value()),
                "markFollow": False,          # markings lie as Painter tiles them (following the hair is removed)
                "seed": int(self.seed.value()), "matted": round(self.matted.value(), 3),
                "tiling": self.tiling.value(), "fuzz": round(self.fuzz.value(), 3), "seamless": self.seamless.isChecked(),
                "modelHeight": round(self.model_h.value()),
                **({"groom": dict(self.groom)} if self.groom else {})}

    def apply_settings(self, s):
        self.loading = True
        i = self.fur.findData("my:" + s["myFur"]) if s.get("myFur") else -1
        if i < 0:
            i = self.fur.findData(s.get("preset"))       # a saved fur since deleted: the fur it came from
        if i >= 0:
            self.fur.setCurrentIndex(i)
            self.preset_changed()
        for key, (sl, v, lo, step, *_ ) in self.sliders.items():
            if key in s.get("ground", {}):
                sl.setValue(s["ground"][key])
        self.model_h.setValue(s.get("modelHeight", 0), emit=False)
        self.tiling.setValue(s.get("tiling", 1))
        gr = s.get("ground", {})
        if gr.get("lengthMM") is not None:
            self.length_mm.setValue(gr["lengthMM"], emit=False)
        elif gr.get("puff") is not None:
            # made before lengths were in millimetres: the length it had, as it lay on the model; its
            # exact 0..1 length is kept until the length is changed, so it bakes as before
            self.length_mm.setValue(round(self.puff_to_mm(gr["puff"], s), 1), emit=False)
            self.kept_puff = (self.length_mm.value(), gr["puff"], self.tile_mm(s))
        cols = s.get("colours") or []
        for key, c in zip(("coat", "marks", "pale"), cols):
            self.set_colour(key, c)
        if s.get("ground", {}).get("tipColour"):
            self.set_colour("tipColour", s["ground"]["tipColour"])
        self.marks.setCurrentIndex(max(0, self.marks.findData(s.get("markings", "none"))))
        self.mscale.setValue(s.get("markScale", 3))
        self.mangle.setValue(int(s.get("markAngle", 90 if s.get("markTurn") == 90 else 0)) % 180)
        self.mfollow.setChecked(bool(s.get("markFollow", False)))
        self.seed.setValue(s.get("seed", 1))
        self.matted.setValue(s.get("matted", 0))
        self.tiling.setValue(s.get("tiling", 1))
        self.seamless.blockSignals(True)
        self.seamless.setChecked(bool(s.get("seamless", False)))     # layers made before it: as they were
        self.seamless.blockSignals(False)
        self.fuzz.setValue(s.get("fuzz", 0.85))
        self.size.setCurrentText(str(s.get("size", 2048)))
        self.set_groom(s.get("groom"))
        self.loading = False

    # -- layers -----------------------------------------------------------------------------
    def layer(self):
        """The fur layer being edited, if it still exists."""
        if self.layer_uid is None:
            return None
        try:
            return ls.get_node_by_uid(self.layer_uid)
        except Exception:
            return None

    def edit_selected(self):
        if not project.is_open():
            return
        for n in ls.get_selected_nodes(ts.get_active_stack()):
            node = n
            while node is not None:
                s = _meta_get(node.uid())
                if s:
                    # The folder holds the settings too; the fill inside it is what gets the maps.
                    fills = [c for c in (node.sub_layers() if hasattr(node, "sub_layers") else [])
                             if isinstance(c, ls.FillLayerNode)]
                    self.layer_uid = (fills[0] if fills else node).uid()
                    self.apply_settings(s)
                    self.status.setText(f"Editing \"{node.get_name()}\".")
                    return
                node = node.get_parent() if hasattr(node, "get_parent") else None
        self.status.setText("Select a fur layer made here (or its folder) first.")

    def changed(self, quick=False):
        """A setting changed: a quick draft while a slider is being dragged, else the full bake."""
        if self.loading:
            return
        self.write_fur_json()
        self.sync_base_colour()
        if self.auto.isChecked() and self.layer() is not None:
            self.want_quick = quick
            self.timer.start(40 if quick else 120)

    def slider_moved(self, key):
        self._show(key)
        # The body's effects need the model's layout (the mesh beside the groom).
        if key in BODY_KEYS and not self.loading and self.sliders[key][0].value() > 0 and not self.groom:
            self.ensure_auto()
        self.changed(quick=self.sliders[key][0].isSliderDown())

    def live(self):
        if self.loading:
            return
        f = self.layer()
        if f is None:
            return
        s = self.settings()
        if self.groom and self.groom.get("auto") and not os.path.exists(os.path.join(self.groom.get("dir", ""), "groom.bin")):
            T = max(1, round(self.tiling.value()))
            if self.groom.get("T") != T:
                self.groom["T"] = T
                self.changed()
                return
        _tile(f, 1 if self.groom else s["tiling"])
        self._fuzz(f, s)
        _meta_set(f.uid(), s)
        self.write_fur_json()

    def _fuzz(self, fill, s):
        try:
            import substance_painter.colormanagement as cm
            stack = ts.get_active_stack()
            w = _ct("FuzzWeight")
            if w and stack.has_channel(w[0]):
                v = s["fuzz"]
                fill.set_source(w[0], cm.Color(v, v, v))
        except Exception:
            pass

    # -- baking -----------------------------------------------------------------------------
    # One baker stays running (fur_bake.mjs --serve), so there is no start-up per change, and it
    # keeps the drawn hairs: a colour change only recolours them. While a slider is dragged it
    # bakes quick drafts at 512; letting go bakes the full size. Only the newest request counts.
    def server(self):
        root = _root()
        # Motif Loom updated (the baker's code changed on disk): start a fresh baker with it.
        code = tuple(os.path.getmtime(os.path.join(root, *p)) for p in (("tools", "fur_bake.mjs"), ("tools", "pngio.mjs"), ("tools", "seams.mjs"), ("tools", "uvscale.mjs"), ("tools", "bodymaps.mjs"), ("app", "material.js"), ("app", "furmarks.js"))
                     if os.path.exists(os.path.join(root, *p)))
        if self.srv is not None and self.srv.state() != QtCore.QProcess.NotRunning:
            if code == getattr(self, "srv_code", code):
                return self.srv
            self.srv.kill()
            self.srv.waitForFinished(3000)
        self.srv_code = code
        node = _node()
        self.srv = QtCore.QProcess(self)
        self.srv.setWorkingDirectory(os.path.join(root, "tools"))
        self.srv.readyReadStandardOutput.connect(self.reply)
        self.srv.start(node, ["fur_bake.mjs", "--serve"])
        self.srv.waitForStarted(10000)
        self.buf, self.busy = b"", None
        return self.srv

    def bake(self, new=False):
        if not project.is_open():
            self.status.setText("Open a project first.")
            return
        if new or self.layer() is None:
            self.layer_uid = None
            self.make_new = True
            self.set_groom(None)         # a new layer starts as the plain tiling coat
        if not getattr(self, "make_new", False) and self.seamless.isChecked() and not self.groom:
            self.ensure_auto()
        quick = bool(getattr(self, "want_quick", False)) and not getattr(self, "make_new", False)
        self.want_quick = False
        s = self.settings()
        stage, self.stage_next = getattr(self, "stage_next", None), None
        if stage is None:
            # A new change: a bake still running (a full size, not a quick preview) is out of date, so
            # stop it rather than wait for it; the baker restarts in a moment.
            if self.busy is not None and not self.busy[1].get("quick"):
                self.stop_baker()
            # Every full bake comes in stages: a quick preview (512, or 1024 for a 4096 bake: a
            # groom spread over the whole model needs that to show anything), then 2048 for a 4096
            # bake, then the full size. A newer change stops the stages.
            if not quick and not getattr(self, "make_new", False) and s["size"] > 512:
                quick, self.paint_full = True, True
            self.stages = ([2048] if s["size"] >= 4096 else []) + [s["size"]] if quick and self.paint_full else []
            # Letting go of a slider: its last draft is already in the viewport, so go straight on
            # to the next stage rather than make the same preview again.
            if quick and self.paint_full and self.stages and getattr(self, "last_draft", None) == _draft_key(s) and self.busy is None:
                quick, s = False, dict(s, size=self.stages.pop(0))
        elif stage < s["size"]:
            s = dict(s, size=stage)
        if quick:
            s = dict(s, size=min(1024 if s["size"] >= 4096 else 512, s["size"]), quick=True)
        if self.busy is not None:
            self.queued = s          # sent when the current bake is back; older ones are dropped
            return
        self.send(s)

    # -- make realistic ----------------------------------------------------------------------------
    # tools/fur_realistic.mjs on this layer's bake folder: it rewrites T_Fur_BaseColor.png (the plain
    # bake kept as T_Fur_BaseColor_baked.png), then the BaseColor texture is reloaded.
    def realistic_clicked(self):
        """Make realistic, on the full-size bake: if that is still coming, once it is in."""
        if not project.is_open():
            return
        if self.layer() is None and not self.find_fur_layer():
            return
        full = self.settings().get("size")
        folder = self.fur_folder(self.layer())
        try:
            with open(os.path.join(folder, "fur.json"), encoding="utf-8") as f:
                baked = json.load(f).get("size")
        except Exception:
            baked = None
        if self.busy is not None or getattr(self, "stages", None) or self.queued is not None or baked != full:
            self.ai_waiting = True
            self.say(f"Fur: Make realistic starts when the {full} px bake is in…")
            if self.busy is None and not getattr(self, "stages", None):
                self.want_quick = False
                self.bake()
            return
        self.make_realistic()

    def fur_folder(self, fill):
        """This fur layer's bake folder: from this session, else as kept with the project."""
        if fill is None:
            return None
        f = self.folders.get(fill.uid())
        if f is None:
            try:
                f = project.Metadata(META).get(f"folder_{fill.uid()}")
            except Exception:
                f = None
            if f and os.path.isdir(f):
                self.folders[fill.uid()] = f
        return f

    def look_changed(self, *_a):
        self.look_text.setVisible(self.look.currentData() == "custom")
        try:
            project.Metadata(META).set("look", {"look": self.look.currentData(), "describe": self.look_text.text()})
        except Exception:
            pass
        if self.real_on:
            self.say("Fur: press Make realistic to use the new look.", busy=False, hold=6000)

    def make_realistic(self):
        if not project.is_open():
            return
        fill = self.layer()
        folder = self.fur_folder(fill)
        if not folder or not os.path.exists(os.path.join(folder, "T_Fur_BaseColor.png")):
            self.say("Fur: grow or update the fur first, then it can be made realistic.", busy=False, hold=6000)
            return
        if self.busy is not None:
            self.ai_waiting = True      # a bake is running: the pass follows the full-size one
            return
        if self.ai_proc is not None:
            self.ai_again = True        # running: once more when it is done (the Realism changed)
            return
        try:
            node = _node()
        except Exception as e:
            self.say(str(e), busy=False, hold=8000)
            return
        p = QtCore.QProcess(self)
        p.setWorkingDirectory(os.path.join(_root(), "tools"))
        p.setProcessChannelMode(QtCore.QProcess.SeparateChannels)
        self.ai_proc, self.ai_buf, self.ai_res, self.ai_fill, self.ai_t0 = p, b"", None, fill.uid(), time.time()
        p.readyReadStandardOutput.connect(self.ai_read)
        p.finished.connect(self.ai_done)
        self.say("Fur: making it realistic (AI)…")
        p.start(node, ["fur_realistic.mjs", folder, "--strength", f"{self.real_amt.value():.2f}",
                       "--look", self.look.currentData() or "auto", "--describe", self.look_text.text().strip(),
                       "--named", "0" if self.mine.isChecked() else "1"])

    def ai_read(self):
        p = self.ai_proc
        if p is None:
            return
        self.ai_buf += bytes(p.readAllStandardOutput())
        while b"\x0a" in self.ai_buf:
            line, self.ai_buf = self.ai_buf.split(b"\x0a", 1)
            try:
                res = json.loads(line.decode("utf-8"))
            except ValueError:
                continue
            if "ok" in res:
                self.ai_res = res
            elif res.get("msg"):
                self.say("Fur: " + res["msg"])

    def ai_done(self, *_a):
        p, self.ai_proc = self.ai_proc, None
        if p is None:
            return
        self.ai_read_rest(p)
        res = self.ai_res or {"ok": False, "error": bytes(p.readAllStandardError()).decode("utf-8", "replace").strip()[-300:] or "the AI pass stopped"}
        fill = self.layer()
        if res.get("ok") and fill is not None and fill.uid() == self.ai_fill:
            self.reload_colour(fill)
            self.real_on = True
            self.say(f"Fur: realistic in {time.time() - self.ai_t0:.0f} s.", busy=False, hold=6000)
        elif not res.get("ok"):
            self.say("Fur: could not make it realistic: " + str(res.get("error")), busy=False, hold=12000)
        if self.ai_again:
            self.ai_again = False
            QtCore.QTimer.singleShot(0, self.make_realistic)

    def ai_read_rest(self, p):
        try:
            self.ai_proc = p
            self.ai_read()
        finally:
            self.ai_proc = None

    def stop_ai(self):
        p, self.ai_proc, self.ai_again = getattr(self, "ai_proc", None), None, False
        if p is not None:
            try:
                p.finished.disconnect()
                p.kill()
                p.waitForFinished(2000)
            except Exception:
                pass

    def reload_colour(self, fill):
        """Show the rewritten T_Fur_BaseColor.png: imported afresh and set on the layer (Painter does
        not always pick up a rewritten file by reloading it)."""
        stack = ts.get_active_stack()
        ch = next((c for c in CHANNELS["BaseColor"] if stack.has_channel(c)), None)
        folder = self.fur_folder(fill)
        try:
            res = resource.import_project_resource(os.path.join(folder, "T_Fur_BaseColor.png"), resource.Usage.TEXTURE,
                                                   name=f"MotifLoomFur_{fill.uid()}_BaseColor", group="Motif Loom Fur")
            fill.set_source(ch, res.identifier())
            self.res.setdefault(fill.uid(), {}).pop("BaseColor", None)   # the next bake imports its own
            self.ignore_until = time.time() + 1.5
        except Exception as e:
            self.say(f"Fur: could not load the colour: {e}", busy=False, hold=8000)

    def stop_baker(self):
        """Stop the bake in progress (it is out of date); the next request starts a fresh baker."""
        try:
            if self.srv is not None:
                self.srv.readyReadStandardOutput.disconnect()
                self.srv.kill()
                self.srv.waitForFinished(2000)
        except Exception:
            pass
        self.srv, self.busy, self.queued, self.buf, self.stages, self.paint_full = None, None, None, b"", [], False

    def send(self, s):
        self.rest_timer.stop()           # a newer bake is coming: its maps replace these
        self.rest = None
        try:
            srv = self.server()
        except Exception as e:
            self.status.setText(str(e))
            return
        self.req_id += 1
        key = None if getattr(self, "make_new", False) else self.layer_uid
        out = self.folders.get(key) if key is not None else None
        if out is None:
            out = os.path.join(_root(), "exports", "_painter_fur", time.strftime("%Y%m%d_%H%M%S") + f"_{self.req_id:04d}")
            if key is not None:
                self.folders[key] = out
        self.busy = (self.req_id, s, time.time())
        self.stop_ai()
        self.say(("Fur: quick preview" if s.get("quick") else f"Fur: baking at {s['size']} px") + f" ({self.fur.currentText()})…")
        srv.write((json.dumps({"id": self.req_id, "settings": s, "out": out}) + chr(10)).encode("utf-8"))

    def reply(self):
        self.buf += bytes(self.srv.readAllStandardOutput())
        while b"\x0a" in self.buf:
            line, self.buf = self.buf.split(b"\x0a", 1)
            try:
                res = json.loads(line.decode("utf-8"))
            except ValueError:
                continue
            if res.get("ready") or self.busy is None or res.get("id") != self.busy[0]:
                continue
            _, s, t0 = self.busy
            self.busy = None
            baked = (res.get("ms") or 0) / 1000
            queued, self.queued = self.queued, None
            try:
                if not res.get("ok"):
                    raise RuntimeError((res.get("error") or "the bake failed").splitlines()[0])
                if queued is None or not s.get("quick"):
                    self.last_draft = _draft_key(s) if s.get("quick") else None
                    was_new = self.make_new
                    ta = time.time()
                    # The base colour only, at once; the other maps (Normal, Roughness, AO, shine,
                    # masks) once the full-size bake is in and nothing more is coming, so each change
                    # loads one map into Painter instead of seven.
                    final = not s.get("quick") and queued is None and not getattr(self, "stages", None)                         and s["size"] == self.settings().get("size")
                    self.apply(res["maps"], s, only=("BaseColor",))
                    self.rest = (res["maps"], s) if final else None
                    if final:
                        self.rest_timer.start()
                    ta = time.time() - ta
                    self.make_new = False
                    if was_new and self.seamless.isChecked() and not self.groom:
                        QtCore.QTimer.singleShot(0, lambda: self.ensure_auto() and self.bake())
                    if was_new and self.mine.isChecked() and not self.below.isChecked():
                        QtCore.QTimer.singleShot(0, lambda: self.below.setChecked(True))
                    what = "Preview" if s.get("quick") else f"{s['size']} px"
                    more = bool(getattr(self, "stages", None)) and queued is None
                    # Where the time went: reading your painting (Update), the bake, loading into Painter.
                    read = getattr(self, "read_secs", 0) if not s.get("quick") or more else 0
                    parts = ([f"reading painting {read:.1f} s"] if read else []) + [f"bake {baked:.1f} s", f"Painter {ta:.1f} s"]
                    if not s.get("quick"):
                        self.read_secs = 0
                    nxt = f". Now {self.stages[0]} px…" if more else "."
                    self.say(f"Fur updated: {what} in {time.time() - t0:.1f} s ({', '.join(parts)})" + nxt,
                             busy=bool(more), hold=6000)
                    if s.get("groom") and not s.get("quick"):
                        self.groom_report(s, True, size=s["size"], seconds=round(time.time() - t0, 1))
                    if self.real_on:          # the bake replaced the realistic colour
                        self.real_on = False
                        if not self.ai_waiting:
                            self.say(f"Fur updated: {what}. Press Make realistic again when the groom is done.", busy=bool(more), hold=8000)
                    final = not s.get("quick") and not more and queued is None and s["size"] == self.settings().get("size")
                    if self.ai_waiting and final:
                        self.ai_waiting = False
                        QtCore.QTimer.singleShot(0, self.make_realistic)
            except Exception as e:
                self.say(f"Fur: could not bake: {e}", busy=False, hold=8000)
                if s.get("groom"):
                    self.groom_report(s, False, error=str(e))
            if queued is not None:
                self.send(queued)
            elif getattr(self, "stages", None):
                self.stage_next = self.stages.pop(0)   # the next stage: 2048, then the full size
                self.want_quick = False
                self.bake()
            else:
                self.paint_full = False

    def apply(self, maps, s, only=None):
        """Load the bake into the fur layer. only: just these maps (the base colour while you are
        still changing things; the rest follow once it settles, see apply_rest)."""
        if only is not None:
            maps = {k: v for k, v in maps.items() if k in only}
        stack = ts.get_active_stack()
        fill = self.layer()
        if fill is None:
            group = ls.insert_group(ls.InsertPosition.from_textureset_stack(stack))
            group.set_name("Motif Loom Fur " + self.fur.currentText())
            fill = ls.insert_fill(ls.InsertPosition.inside_node(group, ls.NodeStack.Substack))
            fill.set_name("Fur")
            self.layer_uid = fill.uid()
            _meta_set(group.uid(), s)
        else:
            par = fill.get_parent()
            if par is not None and par.get_name().startswith("Motif Loom Fur"):
                par.set_name("Motif Loom Fur " + self.fur.currentText())
                _meta_set(par.uid(), s)
        reload_ids = []
        for suffix in ("BaseColor", "Normal", "Roughness", "AO"):
            if suffix not in maps:
                continue
            options = CHANNELS[suffix]
            ch = next((c for c in options if stack.has_channel(c)), None)
            if ch is None and _add_channel(stack, suffix, options[0]):
                ch = options[0]
            if ch is None:
                continue
            old = self.res.get(fill.uid(), {}).get(suffix)
            if old is not None and old[0] == os.path.normcase(maps[suffix]):
                try:                            # same file, rewritten: reload the version in use
                    reload_ids.append(fill.get_source(ch).resource_id)
                except Exception:
                    pass
                continue
            res = resource.import_project_resource(maps[suffix], resource.Usage.TEXTURE,
                                                   name=f"MotifLoomFur_{fill.uid()}_{suffix}", group="Motif Loom Fur")
            self.res.setdefault(fill.uid(), {})[suffix] = (os.path.normcase(maps[suffix]),)
            fill.set_source(ch, res.identifier())
        self._aniso(stack, fill, maps, reload_ids)
        self._masks(fill, maps, reload_ids)
        if only is not None and "BaseColor" not in maps:
            if reload_ids:
                self.reload(reload_ids)
            return
        self.folders[fill.uid()] = os.path.dirname(next(iter(maps.values())))
        try:                                       # kept with the project, for Make realistic later
            project.Metadata(META).set(f"folder_{fill.uid()}", self.folders[fill.uid()])
        except Exception:
            pass
        if reload_ids:
            self.reload(reload_ids)
        _fuzz(stack, fill, {"palette": [s["colours"][0]]}, [])
        self._fuzz(fill, s)
        _tile(fill, 1 if s.get("groom") else s["tiling"])
        _meta_set(fill.uid(), s)
        self.ignore_until = time.time() + 1.5      # the layer changes made here are not painting


    def apply_rest(self):
        """The bake's other maps, once the base colour has settled."""
        if self.rest is None:
            return
        if self.busy is not None or self.queued is not None or getattr(self, "stages", None):
            return                       # another bake is on its way; its own maps follow it
        maps, s = self.rest
        self.rest = None
        try:
            t = time.time()
            self.apply(maps, s, only=tuple(k for k in maps if k != "BaseColor"))
            self.say(f"Fur: all maps in ({time.time() - t:.1f} s).", busy=False, hold=3000)
        except Exception as e:
            self.say(f"Fur: could not load the other maps: {e}", busy=False, hold=8000)

    def _masks(self, fill, maps, reload_ids):
        """Strand ID and Root maps into the project (shelf, group Motif Loom Fur), to use as masks:
        Strand ID for colour variation from strand to strand, Root for root-to-tip changes."""
        for key in ("StrandID", "Root"):
            if key not in maps:
                continue
            try:
                old = self.res.get(fill.uid(), {}).get(key)
                if old is not None and old[0] == os.path.normcase(maps[key]):
                    if len(old) > 1:
                        reload_ids.append(old[1])
                    continue
                res = resource.import_project_resource(maps[key], resource.Usage.TEXTURE,
                                                       name=f"MotifLoomFur_{fill.uid()}_{key}", group="Motif Loom Fur")
                self.res.setdefault(fill.uid(), {})[key] = (os.path.normcase(maps[key]), res.identifier())
            except Exception:
                pass

    def _aniso(self, stack, fill, maps, reload_ids):
        """Shine along the hair: the specular highlight is stretched the way the hair lies (the
        groom), as on real fur. Anisotropy level is a constant; the angle comes from the bake."""
        if "Anisotropy" not in maps:
            return
        try:
            import substance_painter.colormanagement as cm
            lvl = next((c for c in _ct("SpecularRoughnessAnisotropy", "Anisotropylevel") if stack.has_channel(c)), None)
            if lvl is None:
                lvl = (_ct("SpecularRoughnessAnisotropy", "Anisotropylevel") or [None])[0]
                if lvl is None or not _add_channel(stack, "Anisotropy", lvl):
                    return
            ang = (_ct("Anisotropyangle") or [None])[0]
            if ang is None or (not stack.has_channel(ang) and not _add_channel(stack, "Anisotropy", ang)):
                return
            fill.set_source(lvl, cm.Color(0.6, 0.6, 0.6))
            old = self.res.get(fill.uid(), {}).get("Anisotropy")
            if old is not None and old[0] == os.path.normcase(maps["Anisotropy"]):
                try:
                    reload_ids.append(fill.get_source(ang).resource_id)
                except Exception:
                    pass
                return
            res = resource.import_project_resource(maps["Anisotropy"], resource.Usage.TEXTURE,
                                                   name=f"MotifLoomFur_{fill.uid()}_Anisotropy", group="Motif Loom Fur")
            self.res.setdefault(fill.uid(), {})["Anisotropy"] = (os.path.normcase(maps["Anisotropy"]),)
            fill.set_source(ang, res.identifier())
        except Exception:
            pass

    def reload(self, ids):
        """Reload rewritten textures; if Painter is still reloading the last ones, try again shortly."""
        self.pending_reload = ids
        try:
            started = not resource.is_reload_modified_resources_running() and                 resource.reload_modified_resources_async(resource.ResourcesListFilter(ids))
        except ValueError:
            started = True      # Painter's file watcher already picked up the new files
        if not started:
            QtCore.QTimer.singleShot(80, lambda: self.pending_reload is ids and self.reload(ids))
            return
        self.pending_reload = None


    # -- grooming ---------------------------------------------------------------------------
    def groom_id(self, fill):
        name = os.path.splitext(os.path.basename(project.file_path() or project.name() or "project"))[0]
        return "".join(ch if ch.isalnum() or ch in "-_" else "_" for ch in name)[:60] + f"_{fill.uid()}"

    def groom_dir(self, g):
        return os.path.join(_root(), "exports", "_painter_fur", "groom", g)

    def set_groom(self, g):
        """Follow a groom folder (or none): watch it so the groom view's Bake reaches this layer."""
        self.groom = dict(g) if g else None
        # The baker takes care of UV seams from the model (hairs grow over the cut and are carried
        # home): it needs the mesh beside the groom. Groom… writes it; painted grooms get it here.
        if self.groom and self.groom.get("dir") and not os.path.exists(os.path.join(self.groom["dir"], "mesh.obj")):
            try:
                import substance_painter.export as ex
                os.makedirs(self.groom["dir"], exist_ok=True)
                opt = ex.MeshExportOption.BaseMesh if ex.scene_is_triangulated() else ex.MeshExportOption.TriangulatedMesh
                ex.export_mesh(os.path.join(self.groom["dir"], "mesh.obj"), opt)
            except Exception:
                pass
        # A groomed fur is one map over the whole model (not a tile repeated Tiling times), so it
        # needs the texture set's resolution: at 2048 on a 4096 set it would be 5 times coarser
        # than the tiled coat and look soft and blocky. Raise Resolution to the set's (up to 4096).
        if self.groom:
            try:
                fill = self.layer()
                stack = fill.get_stack() if fill is not None and hasattr(fill, "get_stack") else ts.get_active_stack()
                want = min(4096, int(stack.material().get_resolution().width))
                if int(self.size.currentText()) < want and self.size.findText(str(want)) >= 0:
                    was, self.loading = self.loading, True
                    self.size.setCurrentText(str(want))
                    self.loading = was
            except Exception:
                pass
        if self.watcher.directories():
            self.watcher.removePaths(self.watcher.directories())
        if self.groom and os.path.isdir(self.groom["dir"]):
            self.watcher.addPath(self.groom["dir"])
        self.groom_btn.setText("Groom… (groomed)" if self.groom and not self.groom.get("auto") or (self.groom and os.path.exists(os.path.join(self.groom.get("dir", ""), "groom.bin"))) else "Groom…")
        self.below.blockSignals(True)
        self.below.setChecked(bool(self.groom and self.groom.get("below")))
        self.below.blockSignals(False)
        self._sync_mode()
        self.below_hash = None
        on = bool(self.groom and self.groom.get("paint"))
        self.paint_btn.setText("Paint in Painter (on)" if on else "Paint in Painter")
        self.paint_btn.setToolTip("On: click to turn painting off (the Fur groom folder is hidden, your painting kept)." if on else
                                  "Adds layers whose masks you paint white where the fur is longer, shorter, thinner, "
                                  "clumped, fluffed or takes a colour. Then press Update.")
        self.painted_hash = None
        self.ungroom_btn.setEnabled(bool(self.groom))

    def write_fur_json(self):
        """The groom view shows the fur with the panel's settings, and follows them as they change."""
        if not self.groom:
            return
        try:
            s = self.settings()
            s.pop("groom", None)
            s["textureSet"] = self.groom.get("textureSet", "")
            tmp = os.path.join(self.groom["dir"], "fur.json.part")
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(s, f)
            os.replace(tmp, os.path.join(self.groom["dir"], "fur.json"))
        except Exception:
            pass

    def open_groom(self):
        if not project.is_open():
            self.status.setText("Open a project first.")
            return
        fill = self.layer()
        if fill is None:
            self.status.setText("Make a fur layer (New fur layer) or select one (Edit selected) first.")
            return
        import substance_painter.export as ex
        g = self.groom["g"] if self.groom else self.groom_id(fill)   # Painter renumbers layers on reopening
        d = self.groom_dir(g)
        os.makedirs(d, exist_ok=True)
        self.status.setText("Exporting the mesh for grooming…")
        QtWidgets.QApplication.processEvents()
        opt = ex.MeshExportOption.BaseMesh if ex.scene_is_triangulated() else ex.MeshExportOption.TriangulatedMesh
        r = ex.export_mesh(os.path.join(d, "mesh.obj"), opt)
        if not os.path.exists(os.path.join(d, "mesh.obj")):
            self.status.setText(f"Could not export the mesh: {getattr(r, 'message', r)}")
            return
        keep = self.groom if self.groom and self.groom.get("g") == g else {}
        try:
            tset = str(ts.get_active_stack().material().name())
        except Exception:
            tset = ""
        self.set_groom({"g": g, "dir": d, "T": keep.get("T") or max(4, round(self.tiling.value())), "bakeId": keep.get("bakeId", 0),
                        "textureSet": tset, **({"paint": True} if keep.get("paint") else {})})
        self.write_fur_json()
        _meta_set(fill.uid(), self.settings())
        port = 8765
        try:
            if not _port_open(port):
                self.start_studio(port)
        except Exception as e:
            self.status.setText(str(e))
            return
        url = f"http://127.0.0.1:{port}/app/groom.html?g={g}"
        if _groom_window(url):
            self.status.setText("Groom in the Fur groom window. Press Bake to Painter there to bring it onto this layer.")
        else:
            QtGui.QDesktopServices.openUrl(QtCore.QUrl(url))
            self.status.setText("Grooming in the browser. Press Bake to Painter there to bring it onto this layer.")

    def start_studio(self, port):
        """Starts Motif Loom's local server (it serves the groom view), unless it is running."""
        root = _root()
        py = shutil.which("python") or shutil.which("py")
        exe = os.path.join(os.path.dirname(root), "MotifLoom.exe")
        if py:
            ok = QtCore.QProcess.startDetached(py, ["-I", os.path.join(root, "serve.py"), str(port), "--no-browser"], root)
        elif os.path.exists(exe):
            ok = QtCore.QProcess.startDetached(exe, ["--no-browser"], os.path.dirname(exe))
        else:
            raise RuntimeError("Start Motif Loom (MotifLoom.exe or python serve.py) to groom.")
        ok = ok[0] if isinstance(ok, tuple) else ok
        for _ in range(50):
            if _port_open(port):
                return
            QtWidgets.QApplication.processEvents()
            time.sleep(0.1)
        raise RuntimeError("Motif Loom did not start; run MotifLoom.exe, then press Groom… again.")

    def groom_changed(self, _path=None):
        """The groom view saved: bake when it pressed Bake (a new bakeId), onto the layer it was opened for."""
        if not self.groom:
            return
        try:
            with open(os.path.join(self.groom["dir"], "groom.json"), encoding="utf-8") as f:
                meta = json.load(f)
        except Exception:
            return
        if not meta.get("bakeId") or meta["bakeId"] == self.groom.get("bakeId"):
            return
        uid = int(self.groom["g"].rsplit("_", 1)[-1])
        if self.layer() is None and self.layer_uid != uid:
            try:
                ls.get_node_by_uid(uid)
                self.layer_uid = uid
            except Exception:
                self.groom_report(self.settings(), False, error="the fur layer is gone", bakeId=meta["bakeId"])
                return
        self.groom.update(T=meta.get("T", self.groom.get("T", 4)), bakeId=meta["bakeId"])
        self.status.setText("New groom from the browser: baking…")
        self.want_quick = False
        self.bake()

    def groom_report(self, s, ok, **kw):
        g = s.get("groom") or self.groom
        if not g:
            return
        try:
            with open(os.path.join(g["dir"], "painter.json"), "w", encoding="utf-8") as f:
                json.dump({"bakeId": kw.pop("bakeId", g.get("bakeId")), "ok": ok, **kw}, f)
        except Exception:
            pass

    # -- painting the groom in Painter ---------------------------------------------------------
    def _groom_folder(self, fill):
        group = fill.get_parent() if fill is not None else None
        return next((n for n in (group.sub_layers() if group is not None else []) if n.get_name() == GROOM_FOLDER), None)

    def paint_groom(self):
        """Set up the Fur groom folder (mask layers for Longer, Shorter, Thinner, Clump, Fluff).
        Clicked while on, it turns painting off: the folder is hidden (the painting is kept, and
        comes back when it is turned on again) and the fur re-bakes without it."""
        if not project.is_open():
            self.status.setText("Open a project first.")
            return
        if self.groom and self.groom.get("paint"):
            fill = self.layer()
            folder = self._groom_folder(fill)
            if folder is not None:
                try:
                    folder.set_visible(False)
                except Exception:
                    pass
            g = {k: v for k, v in self.groom.items() if k != "paint"}
            keep = g.get("below") or os.path.exists(os.path.join(g.get("dir", ""), "groom.bin"))
            self.set_groom(g if keep else None)
            self.write_fur_json()
            if fill is not None:
                _meta_set(fill.uid(), self.settings())
                self.bake()
            self.status.setText("Paint in Painter is off: the fur ignores the Fur groom folder (hidden, your painting is "
                                "kept). Click Paint in Painter again to turn it back on.")
            return
        fill = self.layer()
        if fill is None:
            self.status.setText("Make a fur layer (New fur layer) or select one (Edit selected) first.")
            return
        try:
            import substance_painter.colormanagement as cm
            stack = fill.get_stack() if hasattr(fill, "get_stack") else ts.get_active_stack()
            chans = _groom_channels(stack)
            group = fill.get_parent()
            folder = next((n for n in (group.sub_layers() if group is not None else []) if n.get_name() == GROOM_FOLDER), None)
            first = None
            if folder is None:
                folder = ls.insert_group(ls.InsertPosition.above_node(fill))
                folder.set_name(GROOM_FOLDER)
                base = ls.insert_fill(ls.InsertPosition.inside_node(folder, ls.NodeStack.Substack))
                base.set_name("Base (leave as is)")
                for name, key, v in GROOM_LAYERS:
                    f = ls.insert_fill(ls.InsertPosition.inside_node(folder, ls.NodeStack.Substack))
                    f.set_name(name)
                    f.active_channels = {chans[key]}
                    f.set_source(chans[key], cm.Color(v, v, v))
                    f.add_mask(ls.MaskBackground.Black)
                    first = first or f
            try:
                folder.set_visible(True)      # turned back on after being turned off
            except Exception:
                pass
            subs = folder.sub_layers()
            base = next((n for n in subs if n.get_name().startswith("Base")), None)
            if base is not None:
                base.active_channels = set(chans.values())
                for key, t in chans.items():
                    v = GROOM_CH[key][1]
                    if v is not None:
                        base.set_source(t, cm.Color(v, v, v))
                self.set_base_colour(base, chans)
            pl = next((n for n in subs if n.get_name() == GROOM_PAINT), None)
            if pl is None:
                # Colours are painted here: a paint layer on top of the folder.
                pl = ls.insert_paint(ls.InsertPosition.inside_node(folder, ls.NodeStack.Substack))
                pl.set_name(GROOM_PAINT)
                first = pl
            # It paints the Fur colour channel only: the brush's other swatches (length, density...)
            # must not leak into the groom.
            for t in stack.all_channels():
                try:
                    pl.set_blending_mode(ls.BlendingMode.Normal if t == chans["colour"] else ls.BlendingMode.Disable, t)
                except Exception:
                    pass
            # Colour layers above the amount layers: paint a mask white where the fur takes that colour.
            subs = folder.sub_layers()
            if not any(n.get_name().startswith("Colour 1") for n in subs):
                below = next((n for n in subs if n.get_name() == GROOM_PAINT), None)
                top = None
                for name, src in GROOM_COLOURS:
                    pos = ls.InsertPosition.below_node(below) if below is not None else ls.InsertPosition.inside_node(folder, ls.NodeStack.Substack)
                    f = ls.insert_fill(pos)
                    f.set_name(name)
                    f.active_channels = {chans["colour"]}
                    h = (self.colours[src][1] if src in self.colours else src).lstrip("#")
                    f.set_source(chans["colour"], cm.Color(*(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))))
                    f.add_mask(ls.MaskBackground.Black)
                    below = f
                    top = top or f
                first = top
            # Whatever is painted in the folder reaches only the groom channels, never the fur's own
            # colour, normal or roughness.
            mine = set(chans.values())
            for t in stack.all_channels():
                if t not in mine:
                    try:
                        folder.set_blending_mode(ls.BlendingMode.Disable, t)
                    except Exception:
                        pass
            tset = str(stack.material().name())
        except Exception as e:
            self.status.setText(f"Could not set up the groom layers: {e}")
            return
        g = self.groom["g"] if self.groom else self.groom_id(fill)   # Painter renumbers layers on reopening
        d = self.groom_dir(g)
        os.makedirs(d, exist_ok=True)
        keep = self.groom if self.groom and self.groom.get("g") == g else {}
        self.set_groom({**keep, "g": g, "dir": d, "T": keep.get("T") or max(4, round(self.tiling.value())),
                        "bakeId": keep.get("bakeId", 0), "textureSet": tset, "paint": True})
        self.write_fur_json()
        _meta_set(fill.uid(), self.settings())
        if first is not None:
            try:
                ls.set_selected_nodes([first])
                if first.get_name() != GROOM_PAINT:
                    ls.set_selection_type(first, ls.SelectionType.Mask)
            except Exception:
                pass
        self.status.setText("Paint the masks in the Fur groom folder white where the fur should take a colour, or be "
                            "longer, shorter, thinner, clumped or fluffed, then press Update.")
        self.painted_changed()

    def say(self, text, busy=True, hold=4000):
        """Status in the panel and, for painting and grooming, on the viewport."""
        self.status.setText(text)
        self.busy_bar.setVisible(busy)
        if self.toast is not None and self.groom:
            try:
                self.toast.say(text, busy, hold)
            except Exception:
                pass

    def set_base_colour(self, base, chans):
        """Unpainted fur keeps the panel's coat colour: the folder's base fill carries it."""
        try:
            import substance_painter.colormanagement as cm
            h = self.colours["coat"][1].lstrip("#")
            base.set_source(chans["colour"], cm.Color(*(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))))
            self.base_coat = self.colours["coat"][1]
        except Exception:
            pass

    def sync_base_colour(self):
        g, fill = self.groom, self.layer()
        if not g or not g.get("paint") or fill is None or getattr(self, "base_coat", None) == self.colours["coat"][1]:
            return
        try:
            group = fill.get_parent()
            folder = next(n for n in group.sub_layers() if n.get_name() == GROOM_FOLDER)
            base = next(n for n in folder.sub_layers() if n.get_name().startswith("Base"))
            self.set_base_colour(base, _groom_channels(fill.get_stack()))
        except Exception:
            pass

    # -- fur colour from the base colour underneath ------------------------------------------
    def mode_changed(self, mine):
        """2. Colour changed: with a fur layer, switch it over now; else it applies to Grow fur."""
        if self.loading:
            return
        self._show_colour_rows()
        if self.layer() is not None and self.below.isChecked() != mine:
            self.below.setChecked(mine)

    def _sync_mode(self):
        if self.layer() is None:
            return
        on = self.below.isChecked()
        for r in (self.mine, self.own):
            r.blockSignals(True)
        self.mine.setChecked(on)
        self.own.setChecked(not on)
        for r in (self.mine, self.own):
            r.blockSignals(False)
        self._show_colour_rows()

    def _show_colour_rows(self):
        for w in getattr(self, "colour_rows", []):
            if w is not None:
                w.setVisible(not self.mine.isChecked())

    def find_fur_layer(self):
        """The fur layer to work on: the one selected, else the only fur in this texture set."""
        self.edit_selected()
        if self.layer() is not None:
            return True
        try:
            furs = [n for n in ls.get_root_layer_nodes(ts.get_active_stack())
                    if n.get_name().startswith("Motif Loom Fur") and _meta_get(n.uid())]
        except Exception:
            furs = []
        if len(furs) == 1:
            fills = [c for c in furs[0].sub_layers() if isinstance(c, ls.FillLayerNode)]
            self.layer_uid = (fills[0] if fills else furs[0]).uid()
            self.apply_settings(_meta_get(furs[0].uid()))
            return True
        self.status.setText("Select the fur layer in the layer stack, or press Grow fur." if furs else
                            "Press Grow fur first.")
        return False

    def below_toggled(self, on):
        if self.loading:
            return
        fill = self.layer()
        if fill is None:
            self.below.blockSignals(True)
            self.below.setChecked(False)
            self.below.blockSignals(False)
            self._sync_mode()
            self.status.setText("Make a fur layer (New fur layer) or select one (Edit selected) first.")
            return
        if on:
            g = self.groom["g"] if self.groom else self.groom_id(fill)
            d = self.groom_dir(g)
            os.makedirs(d, exist_ok=True)
            keep = self.groom or {}
            try:
                tset = str(fill.get_stack().material().name())
            except Exception:
                tset = str(ts.get_active_stack().material().name())
            self.set_groom({**keep, "g": g, "dir": d, "T": keep.get("T") or max(4, round(self.tiling.value())),
                            "bakeId": keep.get("bakeId", 0), "textureSet": tset, "below": True})
            # Only your colours: the fur's own markings would draw over them.
            self.loading = True
            self.marks.setCurrentIndex(max(0, self.marks.findData("none")))
            self.loading = False
            self.read_below(force=True)
        else:
            g = dict(self.groom or {})
            g.pop("below", None)
            self.set_groom(g if (g.get("paint") or os.path.exists(os.path.join(g.get("dir", ""), "groom.bin"))) else None)
            self.want_quick = False
            self.bake()

    def fur_group(self):
        fill = self.layer()
        par = fill.get_parent() if fill is not None else None
        return par if par is not None and par.get_name().startswith("Motif Loom Fur") else fill

    def read_below(self, quiet=False, force=False, bake=True):
        """Read the base colour of everything under the fur (the fur hidden for a moment), and bake
        when it changed."""
        g = self.groom
        if not g or not g.get("below") or not project.is_open():
            return
        if self.busy is not None:
            self.below_timer.start()     # a bake is running: read once it is done
            return
        grp = self.fur_group()
        if grp is None:
            return
        if not quiet:
            self.say("Fur: reading your base colours…")
            QtWidgets.QApplication.processEvents()
        try:
            import hashlib
            import substance_painter.export as ex
            tmp = os.path.join(g["dir"], "_export")
            os.makedirs(tmp, exist_ok=True)
            par = {"fileFormat": "png", "bitDepth": "8", "dithering": False, "paddingAlgorithm": "infinite"}
            src = lambda c: {"destChannel": c, "srcChannel": c, "srcMapType": "documentMap", "srcMapName": "basecolor"}
            cfg = {"exportShaderParams": False, "exportPath": tmp, "defaultExportPreset": "motifloom_below",
                   "exportPresets": [{"name": "motifloom_below", "maps": [
                       {"fileName": "below_colour", "channels": [src("R"), src("G"), src("B")], "parameters": par}]}],
                   "exportList": [{"rootPath": g["textureSet"]}],
                   "exportParameters": [{"parameters": {"sizeLog2": 10, "paddingAlgorithm": "infinite"}}]}
            with ls.ScopedModification("Motif Loom: read colours under the fur"):
                grp.set_visible(False)
            try:
                res = ex.export_project_textures(cfg)
            finally:
                with ls.ScopedModification("Motif Loom: read colours under the fur"):
                    grp.set_visible(True)
            self.ignore_until = time.time() + 2.0
            files = [f for v in (res.textures or {}).values() for f in v]
            if not files:
                raise RuntimeError(getattr(res, "message", "") or "nothing was exported")
            with open(files[0], "rb") as f:
                data = f.read()
            h = hashlib.md5(data).hexdigest()
            out = os.path.join(g["dir"], "painted_colour.png")
            if h == self.below_hash and os.path.exists(out) and not force:
                if self.toast is not None and self.toast.busy and self.busy is None:
                    self.toast.hide()
                    self.busy_bar.hide()
                return
            self.below_hash = h
            with open(out + ".part", "wb") as f:
                f.write(data)
            os.replace(out + ".part", out)
        except Exception as e:
            self.say(f"Fur: could not read the base colours: {e}", busy=False, hold=8000)
            return
        if not bake:
            return
        self.say("Fur: growing it in your colours…")
        self.want_quick = False
        self.bake()

    def update_clicked(self):
        """Update: read the painted colours and groom masks (if this fur uses them), then bake once."""
        if not project.is_open():
            self.status.setText("Open a project first.")
            return
        if self.layer() is None and not self.find_fur_layer():
            return
        g = self.groom
        if g and (g.get("below") or g.get("paint")) and project.is_open():
            if self.busy is not None:
                self.status.setText("Still baking: press Update again when it is done.")
                return
            self.say("Fur: reading what you painted…")
            QtWidgets.QApplication.processEvents()
            tr = time.time()
            if g.get("paint"):
                self.painted_changed(quiet=True, bake=False, force=True)
            if g.get("below"):
                self.read_below(force=True, bake=False)
            self.read_secs = time.time() - tr
        self.want_quick = False
        self.bake()

    def stroke_ended(self):
        """A stroke ended on the 3D or 2D view. Painting updates only when you press Update."""
        if not AUTO_PAINT:
            return
        g = self.groom
        if not g or time.time() < self.ignore_until:
            return
        if g.get("below") and not self.in_fur_group():
            self.below_timer.start()
        if g.get("paint"):
            self.stack_changed()

    def in_fur_group(self):
        """Is the selected layer part of the fur itself (so painting there is not base colour)?"""
        grp = self.fur_group()
        try:
            uid = grp.uid()
            for n in ls.get_selected_nodes(ts.get_active_stack()):
                while n is not None:
                    if n.uid() == uid:
                        return True
                    n = n.get_parent()
        except Exception:
            pass
        return False

    def in_groom_folder(self):
        """Is a layer (or mask) inside the Fur groom folder selected?"""
        try:
            for n in ls.get_selected_nodes(ts.get_active_stack()):
                while n is not None:
                    if n.get_name() == GROOM_FOLDER:
                        return True
                    n = n.get_parent()
        except Exception:
            pass
        return False

    def stack_changed(self, _e=None):
        if not AUTO_PAINT:
            return
        g = self.groom
        if g and g.get("paint") and time.time() >= self.ignore_until and self.in_groom_folder():
            self.paint_timer.start()

    def texture_changed(self, e):
        """Painter repainted a texture: if it is one of the groom amounts, re-bake shortly."""
        g = self.groom
        if not AUTO_PAINT or not g or not g.get("paint") or time.time() < self.ignore_until:
            return
        try:
            if not str(e.channel_type).split(".")[-1].startswith("User"):
                return
            if str(ts.Stack(e.stack_id).material().name()) != g.get("textureSet"):
                return
        except Exception:
            return
        if not self.paint_timer.isActive() and self.busy is None:
            self.say("Fur: painting noticed. It updates when you stop…")
        self.paint_timer.start()

    def painted_changed(self, quiet=False, bake=True, force=False):
        """Export the painted amounts (512 px) beside the groom, and bake if they changed."""
        g = self.groom
        if not g or not g.get("paint") or not project.is_open():
            return
        quiet = quiet or self.busy is not None     # a bake is running: its own messages show
        if not quiet:
            self.say("Fur: reading your painting…")
            QtWidgets.QApplication.processEvents()
        try:
            import hashlib
            import substance_painter.export as ex
            fill = self.layer()
            stack = fill.get_stack() if fill is not None and hasattr(fill, "get_stack") else ts.get_active_stack()
            chans = _groom_channels(stack)
            tmp = os.path.join(g["dir"], "_export")
            os.makedirs(tmp, exist_ok=True)

            def src(key, dest):
                return {"destChannel": dest, "srcChannel": "L", "srcMapType": "documentMap",
                        "srcMapName": chans[key].name.lower()}
            par = {"fileFormat": "png", "bitDepth": "8", "dithering": False, "paddingAlgorithm": "infinite"}
            cfg = {"exportShaderParams": False, "exportPath": tmp, "defaultExportPreset": "motifloom_groom",
                   "exportPresets": [{"name": "motifloom_groom", "maps": [
                       {"fileName": "painted", "channels": [src("len", "R"), src("dens", "G"), src("clump", "B")], "parameters": par},
                       {"fileName": "painted_fluff", "channels": [src("fluff", "L")], "parameters": par},
                       {"fileName": "painted_colour", "channels": [dict(src("colour", "R"), srcChannel="R"),
                                                                   dict(src("colour", "G"), srcChannel="G"),
                                                                   dict(src("colour", "B"), srcChannel="B")], "parameters": par}]}],
                   "exportList": [{"rootPath": g["textureSet"]}],
                   "exportParameters": [{"parameters": {"sizeLog2": 9, "paddingAlgorithm": "infinite"}}]}
            res = ex.export_project_textures(cfg)
            self.ignore_until = time.time() + 1.5
            files = {os.path.splitext(os.path.basename(f))[0]: f for v in (res.textures or {}).values() for f in v}
            if "painted" not in files:
                raise RuntimeError(getattr(res, "message", "") or "nothing was exported")
            data = {}
            for name in ("painted", "painted_fluff", "painted_colour"):
                if name in files:
                    with open(files[name], "rb") as f:
                        data[name] = f.read()
            h = hashlib.md5(b"".join(data.values())).hexdigest()
            on_disk = os.path.join(g["dir"], "painted.png")
            if self.painted_hash is None and os.path.exists(on_disk):
                old = b""                               # first check after opening: compare with the last export
                for name in data:
                    fp = os.path.join(g["dir"], name + ".png")
                    if os.path.exists(fp):
                        with open(fp, "rb") as f:
                            old += f.read()
                self.painted_hash = hashlib.md5(old).hexdigest()
            if h == self.painted_hash and os.path.exists(on_disk) and not force:
                if not quiet:
                    self.say("Fur: no change to the groom amounts.", busy=False, hold=2500)
                elif self.busy is None:
                    self.busy_bar.hide()
                    if self.toast is not None and self.toast.busy:
                        self.toast.hide()
                        self.toast.spin.stop()
                return
            self.painted_hash = h
            for name in ("painted_fluff", "painted_colour", "painted"):     # painted.png last: the groom view watches it
                if name == "painted_colour" and g.get("below"):
                    continue                     # the colours come from the base colour underneath
                if name in data:
                    part = os.path.join(g["dir"], name + ".png.part")
                    with open(part, "wb") as f:
                        f.write(data[name])
                    os.replace(part, os.path.join(g["dir"], name + ".png"))
        except Exception as e:
            self.say(f"Fur: could not read the painted groom: {e}", busy=False, hold=8000)
            return
        if not bake:
            return
        if quiet:
            self.say("Fur: your painting changed…")
        self.paint_full = True
        self.want_quick = True
        self.bake()

    def ensure_auto(self):
        """Seamless on the model: with no groom yet, the baker combs the coat over the model from
        its mesh (written beside the groom by set_groom). Returns True when it was turned on."""
        fill = self.layer()
        if fill is None or self.groom:
            return False
        try:
            tset = str(fill.get_stack().material().name())
        except Exception:
            tset = ""
        g = self.groom_id(fill)
        self.set_groom({"g": g, "dir": self.groom_dir(g), "T": max(1, round(self.tiling.value())), "auto": True,
                        "bakeId": 0, "textureSet": tset})
        return True

    def seamless_toggled(self, on):
        if self.loading:
            return
        fill = self.layer()
        if on:
            if self.ensure_auto():
                self.bake()
        elif self.groom and self.groom.get("auto") and not os.path.exists(os.path.join(self.groom.get("dir", ""), "groom.bin")) \
                and not self.groom.get("paint") and not self.groom.get("below"):
            self.set_groom(None)
            if fill is not None:
                self.bake()
        if fill is not None:
            _meta_set(fill.uid(), self.settings())

    def remove_groom(self):
        self.seamless.blockSignals(True)
        self.seamless.setChecked(False)      # back to the tiling coat, and it stays so
        self.seamless.blockSignals(False)
        fill = self.layer()
        self.below.blockSignals(True)
        self.below.setChecked(False)
        self.below.blockSignals(False)
        self._sync_mode()
        self.set_groom(None)
        if fill is not None:
            self.bake()
        self.status.setText("Groom removed: back to the tiling coat.")


# The groom amounts painted in Painter: user channels (label, neutral value), and the layers that
# paint them (name, amount, value). Length is 50% grey as made, white twice as long.
GROOM_CH = {"len": ("Fur length", 0.5), "dens": ("Fur density", 1.0), "clump": ("Fur clump", 0.0), "fluff": ("Fur fluff", 0.0),
            "colour": ("Fur colour", None)}      # colour: RGB, the coat colour until painted
GROOM_PAINT = "Fur colours (paint here)"
# Colour layers: a fill carrying one fur colour, with a black mask to paint white where the fur
# takes it (name, which colour to start from: a panel colour key or a hex value).
GROOM_COLOURS = (("Colour 1 (paint mask)", "marks"), ("Colour 2 (paint mask)", "pale"), ("Colour 3 (paint mask)", "#c98a5a"))
GROOM_LAYERS = (("Longer", "len", 1.0), ("Shorter", "len", 0.1), ("Thinner", "dens", 0.0), ("Clump", "clump", 1.0), ("Fluff", "fluff", 1.0))
GROOM_FOLDER = "Fur groom (paint the masks)"
# Painting updates the fur only when Update is pressed (True: also a moment after each stroke).
AUTO_PAINT = False


def _groom_channels(stack):
    """The Fur length/density/clump/fluff user channels of this texture set, added if missing."""
    have = {}
    for t, c in stack.all_channels().items():
        try:
            have[c.label()] = t
        except Exception:
            pass
    used = set(stack.all_channels())
    out = {}
    for key, (label, _) in GROOM_CH.items():
        if label in have:
            out[key] = have[label]
            continue
        free = next(t for t in (getattr(ts.ChannelType, f"User{i}", None) for i in range(32)) if t is not None and t not in used)
        stack.add_channel(free, ts.ChannelFormat.sRGB8 if key == "colour" else ts.ChannelFormat.L8, label)
        used.add(free)
        out[key] = free
    return out


def _port_open(port):
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=0.3):
            return True
    except OSError:
        return False


def start_plugin():
    global _menu, _dock
    _menu = QtWidgets.QMenu("Motif Loom", ui.get_main_window())
    _menu.addAction("Import export folder…").triggered.connect(_ask)
    _menu.addAction("Fur generator").triggered.connect(_open_panel)
    ui.add_menu(_menu)
    _dock = ui.add_dock_widget(FurPanel())


def _groom_window(url):
    """Open the groom view in its own app window (Edge or Chrome without tabs or address bar).
    Painter's built-in web view has no GPU, so the live fur cannot draw inside a Painter panel.
    False when neither browser is found; the default browser is used then."""
    pf = [os.environ.get(k, "") for k in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")]
    for exe in [os.path.join(b, *rel) for b in pf if b for rel in (
            ("Microsoft", "Edge", "Application", "msedge.exe"), ("Google", "Chrome", "Application", "chrome.exe"))]:
        if os.path.exists(exe):
            try:
                g = ui.get_main_window().geometry()
                size = f"--window-size={int(g.width() * 0.75)},{int(g.height() * 0.85)}"
            except Exception:
                size = "--window-size=1400,900"
            if QtCore.QProcess.startDetached(exe, [f"--app={url}", size]):
                return True
    return False


def close_plugin():
    global _menu, _dock
    while _FILTERS:
        try:
            f = _FILTERS.pop()
            QtWidgets.QApplication.instance().removeEventFilter(f)
            f.deleteLater()
        except Exception:
            pass
    try:
        import substance_painter.event as spe
        while _HOOKS:
            spe.DISPATCHER.disconnect(*_HOOKS.pop())
    except Exception:
        pass
    while _TOASTS:
        try:
            _TOASTS.pop().deleteLater()
        except Exception:
            pass
    for w in (_menu, _dock):
        if w:
            ui.delete_ui_element(w)
    _menu = _dock = None


def _open_panel():
    if _dock is not None:
        _dock.show()
        _dock.raise_()
