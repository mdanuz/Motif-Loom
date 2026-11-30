"""Motif Loom Hair for Adobe Substance 3D Painter: human hair on skin, apart from the fur.

Eyebrows, stubble and beards, moustache, scalp, chest, arm, leg and back hair, grown hair by hair
over your character's skin and laid on as one layer (masked by the hair itself, so the skin shows
between hairs). Each zone is painted: press Paint beside it and paint white where the hair grows
(soft edges thin it out). Every zone has its presets and its own controls; changes re-bake in a
moment, and Update reads your painted zones again.

Install: copy this file into Painter's python/plugins folder (Python > Plugins Folder), then
Python > Reload Plugins; the panel is Window > Motif Loom Hair. Needs Node.js (nodejs.org) and the
motif-loom folder (asked once). It bakes with tools/hair_bake.mjs into exports/_painter_hair/.
"""

import json
import os
import shutil
import socket
import time

import substance_painter.layerstack as ls
import substance_painter.project as project
import substance_painter.resource as resource
import substance_painter.textureset as ts
import substance_painter.ui as ui

try:
    from PySide6 import QtCore, QtGui, QtWidgets
except ImportError:  # Painter 9 ships PySide2
    from PySide2 import QtCore, QtGui, QtWidgets

META = "motifloom_hair"
GROUP = "Motif Loom Hair"
ZONE_FOLDER = "Hair zones (paint white where hair grows)"
ZONE_LABEL = "Hair zone: {}"
ZONE_BASE = "Zone base (black: no hair)"
SHADOW = "Skin shadow"


def _ct(*names):
    return [getattr(ts.ChannelType, n) for n in names if hasattr(ts.ChannelType, n)]


CHANNELS = {"BaseColor": _ct("BaseColor"), "Normal": _ct("Normal"), "Roughness": _ct("Roughness", "SpecularRoughness")}


def _root():
    here = os.path.dirname(os.path.abspath(__file__))
    if os.path.exists(os.path.join(here, "hair_bake.mjs")):
        return os.path.dirname(here)
    s = QtCore.QSettings("Motif Loom", "Painter")
    r = s.value("root", "")
    if r and os.path.exists(os.path.join(r, "tools", "hair_bake.mjs")):
        return r
    r = QtWidgets.QFileDialog.getExistingDirectory(ui.get_main_window(), "Where is the motif-loom folder?")
    if r and os.path.exists(os.path.join(r, "tools", "hair_bake.mjs")):
        s.setValue("root", r)
        return r
    raise RuntimeError("Could not find the motif-loom folder (it holds tools/hair_bake.mjs).")


def _node():
    n = shutil.which("node")
    for c in (n, r"C:\Program Files\nodejs\node.exe", "/usr/local/bin/node", "/opt/homebrew/bin/node"):
        if c and os.path.exists(c):
            return c
    raise RuntimeError("Node.js is needed to bake the hair: install it from nodejs.org.")


def _hex(c):
    return "#%02x%02x%02x" % (c.red(), c.green(), c.blue())


class SliderBox(QtWidgets.QWidget):
    """A number: a slider to drag, a box to type an exact value, and a reset to the preset's."""
    valueChanged = QtCore.Signal(float)
    sliderReleased = QtCore.Signal()

    def __init__(self, lo, hi, step, suffix="", parent=None):
        super().__init__(parent)
        self.lo, self.step, self._sync, self.default = lo, step, False, None
        self.s = QtWidgets.QSlider(QtCore.Qt.Horizontal)
        self.s.setRange(0, round((hi - lo) / step))
        self.b = QtWidgets.QDoubleSpinBox()
        self.b.setRange(lo, hi)
        self.b.setDecimals(0 if step >= 1 else (3 if step < 0.01 else 2))
        self.b.setSingleStep(step)
        self.b.setSuffix(suffix)
        self.b.setKeyboardTracking(False)
        self.b.setButtonSymbols(QtWidgets.QAbstractSpinBox.NoButtons)
        self.b.setAlignment(QtCore.Qt.AlignRight)
        self.b.setFixedWidth(66)
        self.r = QtWidgets.QToolButton()
        self.r.setText("\u21ba")
        self.r.setAutoRaise(True)
        self.r.setFixedWidth(20)
        self.r.setToolTip("Back to the preset's value")
        self.r.clicked.connect(self.reset)
        row = QtWidgets.QHBoxLayout(self)
        row.setContentsMargins(0, 0, 0, 0)
        row.addWidget(self.s, 1)
        row.addWidget(self.b)
        row.addWidget(self.r)
        self.s.valueChanged.connect(self._from_slider)
        self.s.sliderReleased.connect(self.sliderReleased.emit)
        self.b.valueChanged.connect(self._from_box)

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

    def setValue(self, x, emit=True):
        self._sync = True
        self.b.setValue(x)
        self.s.setValue(round((self.b.value() - self.lo) / self.step))
        self._sync = False
        self._lit()
        if emit:
            self.valueChanged.emit(self.value())

    def setDefault(self, x):
        self.default = x
        self._lit()

    def reset(self):
        if self.default is not None:
            self.setValue(self.default)

    def _lit(self):
        d = self.default
        self.r.setEnabled(d is not None and abs(self.b.value() - d) > self.step * 0.01)

    def isSliderDown(self):
        return self.s.isSliderDown()


class HairPanel(QtWidgets.QWidget):
    def __init__(self):
        super().__init__()
        self.setObjectName("MotifLoomHair")
        self.setWindowTitle("Motif Loom Hair")
        self.loading = False
        self.info = None              # zones, controls and presets from the baker
        self.state = {"size": 2048, "colour": "#2a1f17", "seed": 1, "zones": {}}
        self.current = "brows"
        self.srv, self.busy, self.queued, self.buf, self.req_id = None, None, None, b"", 0
        self.res_ids = {}
        self.timer = QtCore.QTimer(self, singleShot=True, interval=250)
        self.timer.timeout.connect(self.bake)
        # the Hair Groom view: Send to Painter writes groom/bake.json, watched here
        self.groom_watch = QtCore.QFileSystemWatcher(self)
        self.groom_watch.directoryChanged.connect(self.groom_sent)
        self.groom_seen = 0

        # Everything sits in a scroll area, so the panel never makes Painter's window taller
        # than the screen (eight zones and seventeen controls are taller than most).
        outer = QtWidgets.QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        scroll = QtWidgets.QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QtWidgets.QFrame.NoFrame)
        outer.addWidget(scroll)
        inner = QtWidgets.QWidget()
        scroll.setWidget(inner)
        self.setMinimumHeight(120)
        lay = QtWidgets.QVBoxLayout(inner)
        top = QtWidgets.QFormLayout()
        lay.addLayout(top)
        self.colour_btn = QtWidgets.QPushButton("Hair colour")
        self.colour_btn.clicked.connect(lambda: self.pick("colour"))
        top.addRow("Colour", self.colour_btn)
        self.size = QtWidgets.QComboBox()
        for s in ("1024", "2048", "4096", "8192"):
            self.size.addItem(s)
        self.size.setCurrentText("2048")
        self.size.currentIndexChanged.connect(lambda _=0: self.changed())
        top.addRow("Resolution", self.size)
        # Hair is grown at its real size, so the model's scale matters: 0 guesses it from the
        # units (metres, centimetres or millimetres); a stylised or oddly scaled character gets
        # its height here (Builder-like brutes drawn 1 m tall in centimetres, say).
        self.height = SliderBox(0, 250, 1, " cm")
        self.height.setToolTip("How tall the character is, so hair is its real size on it.\n0: worked out from the model's units.")
        self.height.setDefault(0)
        self.height.valueChanged.connect(lambda _=0: None if self.height.isSliderDown() else self.changed())
        self.height.sliderReleased.connect(lambda: self.changed())
        top.addRow("Character height", self.height)
        btns = QtWidgets.QHBoxLayout()
        self.update_btn = QtWidgets.QPushButton("Update")
        self.update_btn.setToolTip("Read the painted zones again and bake the hair.")
        self.update_btn.clicked.connect(lambda: self.bake(read=True))
        btns.addWidget(self.update_btn)
        top.addRow("", btns)

        # Zones: on/off, preset, Paint; clicking a zone's name shows its controls below.
        self.zone_box = QtWidgets.QGroupBox("Zones")
        zl = QtWidgets.QGridLayout(self.zone_box)
        zl.setColumnStretch(1, 1)
        self.zone_rows = {}
        lay.addWidget(self.zone_box)

        self.ctl_box = QtWidgets.QGroupBox("Eyebrows")
        self.ctl_form = QtWidgets.QFormLayout(self.ctl_box)
        lay.addWidget(self.ctl_box)
        self.sliders = {}
        self.zone_colour = QtWidgets.QPushButton("Zone colour")
        self.zone_colour.clicked.connect(lambda: self.pick("zone"))
        self.status = QtWidgets.QLabel("")
        self.status.setWordWrap(True)
        lay.addWidget(self.status)
        lay.addStretch(1)
        self.load_info()
        project_events(self)

    # -- set-up ------------------------------------------------------------------------------
    def load_info(self):
        try:
            p = QtCore.QProcess()
            p.setWorkingDirectory(os.path.join(_root(), "tools"))
            p.start(_node(), ["hair_bake.mjs", "--presets"])
            p.waitForFinished(30000)
            self.info = json.loads(bytes(p.readAllStandardOutput()).decode("utf-8"))
        except Exception as e:
            self.status.setText(f"Could not start the hair baker: {e}")
            return
        zl = self.zone_box.layout()
        for r, z in enumerate(self.info["zones"]):
            zid = z["id"]
            on = QtWidgets.QCheckBox()
            name = QtWidgets.QPushButton(z["label"])
            name.setFlat(True)
            name.setStyleSheet("text-align: left;")
            name.clicked.connect(lambda _=0, k=zid: self.show_zone(k))
            pre = QtWidgets.QComboBox()
            for k in self.info["presets"].get(zid, {}):
                pre.addItem(k)
            paint = QtWidgets.QPushButton("Paint")
            paint.setToolTip(f"Paint white where the {z['label'].lower()} grow (soft edges thin it out).")
            paint.clicked.connect(lambda _=0, k=zid: self.paint_zone(k))
            on.toggled.connect(lambda v, k=zid: self.zone_on(k, v))
            pre.currentTextChanged.connect(lambda t, k=zid: self.preset_changed(k, t))
            zl.addWidget(on, r, 0)
            zl.addWidget(name, r, 1)
            zl.addWidget(pre, r, 2)
            zl.addWidget(paint, r, 3)
            groom = QtWidgets.QPushButton("Groom…")
            groom.setToolTip(f"Comb, part, trim and shape the {z['label'].lower()} on the 3D model (opens the Hair Groom view).")
            groom.clicked.connect(lambda _=0, k=zid: self.groom_zone(k))
            zl.addWidget(groom, r, 4)
            self.zone_rows[zid] = (on, name, pre, paint)
        for key, label, lo, hi, step, unit in self.info["controls"]:
            sb = SliderBox(lo, hi, step, " " + unit if unit in ("mm", "hairs per cm²") else ("°" if key == "angle" else ""))
            if unit and unit not in ("mm",):
                sb.setToolTip(unit)
            sb.valueChanged.connect(lambda _=0, k=key: self.control_moved(k))
            sb.sliderReleased.connect(lambda: self.changed())
            self.ctl_form.addRow(label, sb)
            self.sliders[key] = sb
        self.ctl_form.addRow("", self.zone_colour)
        self.read_state()
        self.show_zone("brows")

    def zone(self, zid):
        z = self.state["zones"].setdefault(zid, {"enabled": False, "preset": next(iter(self.info["presets"].get(zid, {"": 0}))), "settings": {}})
        return z

    def preset_values(self, zid):
        z = self.zone(zid)
        pre = self.info["presets"].get(zid, {})
        return dict(pre.get(z["preset"]) or next(iter(pre.values()), {}))

    def values(self, zid):
        v = self.preset_values(zid)
        v.update(self.zone(zid)["settings"])
        return v

    def show_zone(self, zid):
        self.current = zid
        label = next(z["label"] for z in self.info["zones"] if z["id"] == zid)
        self.ctl_box.setTitle(f"{label}: {self.zone(zid)['preset']}")
        base, v = self.preset_values(zid), self.values(zid)
        self.loading = True
        for k, sb in self.sliders.items():
            sb.setDefault(base.get(k))
            sb.setValue(v.get(k, base.get(k, 0)), emit=False)
        self.set_btn(self.zone_colour, v.get("colour", self.state["colour"]))
        self.loading = False
        for k, (on, name, pre, paint) in self.zone_rows.items():
            f = name.font()
            f.setBold(k == zid)
            name.setFont(f)

    def set_btn(self, b, hexc):
        q = QtGui.QColor(hexc)
        b.setStyleSheet(f"background: {hexc}; color: {'#000' if q.lightness() > 140 else '#fff'};")

    # -- changes -----------------------------------------------------------------------------
    def control_moved(self, key):
        if self.loading:
            return
        sb = self.sliders[key]
        z = self.zone(self.current)
        base = self.preset_values(self.current)
        if base.get(key) is not None and abs(sb.value() - base[key]) < 1e-9:
            z["settings"].pop(key, None)
        else:
            z["settings"][key] = round(sb.value(), 4)
        if not sb.isSliderDown():
            self.changed()

    def zone_on(self, zid, on):
        if self.loading:
            return
        self.zone(zid)["enabled"] = bool(on)
        self.show_zone(zid)
        if on and not self.zone_layer(zid):
            self.status.setText(f"Press Paint beside {zid} and paint white where it grows.")
        self.changed()

    def preset_changed(self, zid, name):
        if self.loading:
            return
        z = self.zone(zid)
        z["preset"] = name
        z["settings"] = {k: v for k, v in z["settings"].items() if k == "colour"}    # a preset starts afresh (keeps your colour)
        self.show_zone(zid)
        self.changed()

    def pick(self, which):
        cur = self.state["colour"] if which == "colour" else self.values(self.current).get("colour", self.state["colour"])
        c = QtWidgets.QColorDialog.getColor(QtGui.QColor(cur), self, "Hair colour")
        if not c.isValid():
            return
        if which == "colour":
            self.state["colour"] = _hex(c)
            self.set_btn(self.colour_btn, self.state["colour"])
            for zid in self.state["zones"]:
                self.zone(zid)["settings"].pop("colour", None)
        else:
            self.zone(self.current)["settings"]["colour"] = _hex(c)
        self.show_zone(self.current)
        self.changed()

    def changed(self):
        if self.loading:
            return
        self.state["size"] = int(self.size.currentText())
        self.state["heightCM"] = round(self.height.value())
        self.save_state()
        self.timer.start()

    # -- state in the project ------------------------------------------------------------------
    def tset(self):
        try:
            return str(ts.get_active_stack().material().name())
        except Exception:
            return ""

    def read_state(self):
        self.loading = True
        try:
            s = project.Metadata(META).get(f"hair_{self.tset()}") if project.is_open() else None
        except Exception:
            s = None
        if s:
            self.state.update(s)
        for zid, (on, name, pre, paint) in self.zone_rows.items():
            z = self.zone(zid)
            on.setChecked(bool(z.get("enabled")))
            i = pre.findText(z.get("preset", ""))
            if i < 0 and pre.count():
                # a preset renamed since this was saved: take the zone's first, and say so in the list
                i = 0
                z["preset"] = pre.itemText(0)
            if i >= 0:
                pre.setCurrentIndex(i)
        self.size.setCurrentText(str(self.state.get("size", 2048)))
        self.height.setValue(self.state.get("heightCM", 0), emit=False)
        self.set_btn(self.colour_btn, self.state.get("colour", "#2a1f17"))
        self.loading = False

    def save_state(self):
        try:
            if project.is_open():
                project.Metadata(META).set(f"hair_{self.tset()}", self.state)
        except Exception:
            pass

    # -- folders -------------------------------------------------------------------------------
    def folder(self):
        name = os.path.splitext(os.path.basename(project.file_path() or project.name() or "project"))[0]
        safe = "".join(ch if ch.isalnum() or ch in "-_" else "_" for ch in name)[:60] + "_" + "".join(ch if ch.isalnum() else "_" for ch in self.tset())
        d = os.path.join(_root(), "exports", "_painter_hair", safe)
        os.makedirs(d, exist_ok=True)
        return d

    def mesh(self, fresh=False):
        """The model as an OBJ beside the hair (the baker needs its shape for real sizes and flow).
        fresh: export it again (Update does, so a reloaded or changed mesh is picked up)."""
        p = os.path.join(self.folder(), "mesh.obj")
        if fresh or not os.path.exists(p):
            import substance_painter.export as ex
            opt = ex.MeshExportOption.BaseMesh if ex.scene_is_triangulated() else ex.MeshExportOption.TriangulatedMesh
            ex.export_mesh(p, opt)
        return p

    # -- zones: a user channel each, painted on a layer of its own -------------------------------
    def zone_channel(self, stack, zid, create=True):
        label = ZONE_LABEL.format(next(z["label"] for z in self.info["zones"] if z["id"] == zid))
        used = set(stack.all_channels())
        for t, c in stack.all_channels().items():
            try:
                if c.label() == label:
                    return t
            except Exception:
                pass
        if not create:
            return None
        free = next((t for t in (getattr(ts.ChannelType, f"User{i}", None) for i in range(32)) if t is not None and t not in used), None)
        if free is None:
            raise RuntimeError("This texture set has no free user channel for another hair zone.")
        stack.add_channel(free, ts.ChannelFormat.L8, label)
        return free

    def zone_folder(self, stack, create=True):
        for n in ls.get_root_layer_nodes(stack):
            if n.get_name() == ZONE_FOLDER:
                return n
        if not create:
            return None
        f = ls.insert_group(ls.InsertPosition.from_textureset_stack(stack))
        f.set_name(ZONE_FOLDER)
        return f

    def zone_channels(self, stack):
        out = set()
        for t, c in stack.all_channels().items():
            try:
                if c.label().startswith(ZONE_LABEL.format("")):
                    out.add(t)
            except Exception:
                pass
        return out

    def zone_base(self, stack, folder):
        """A black fill under the zones. A new channel starts white all over in Painter, so
        without it every zone would grow hair over the whole body before you paint anything."""
        import substance_painter.colormanagement as cm
        subs = folder.sub_layers()
        base = next((n for n in subs if n.get_name() == ZONE_BASE), None)
        if base is None:
            pos = ls.InsertPosition.below_node(subs[-1]) if subs else ls.InsertPosition.inside_node(folder, ls.NodeStack.Substack)
            base = ls.insert_fill(pos)
            base.set_name(ZONE_BASE)
        want = self.zone_channels(stack)
        if set(base.active_channels) != want:
            base.active_channels = want
        for ch in want:
            base.set_source(ch, cm.Color(0.0, 0.0, 0.0))
        return base

    def zone_layer(self, zid):
        try:
            stack = ts.get_active_stack()
            f = self.zone_folder(stack, create=False)
            if f is None:
                return None
            label = ZONE_LABEL.format(next(z["label"] for z in self.info["zones"] if z["id"] == zid))
            return next((n for n in f.sub_layers() if n.get_name() == label and isinstance(n, ls.FillLayerNode)), None)
        except Exception:
            return None

    def paint_zone(self, zid):
        if not project.is_open():
            self.status.setText("Open a project first.")
            return
        try:
            import substance_painter.colormanagement as cm
            stack = ts.get_active_stack()
            ch = self.zone_channel(stack, zid)
            folder = self.zone_folder(stack)
            label = ZONE_LABEL.format(next(z["label"] for z in self.info["zones"] if z["id"] == zid))
            # Zones from the first version were paint layers, which paint every channel at once:
            # keep them, hidden and renamed, so nothing of yours is lost.
            for n in folder.sub_layers():
                if n.get_name() == label and isinstance(n, ls.PaintLayerNode):
                    n.set_name(label + " (old, paints every channel)")
                    n.set_visible(False)
            layer = self.zone_layer(zid)
            if layer is None:
                # A white fill on this zone's channel only, shown through a black mask: what you
                # paint in the mask is where the hair grows, and no other channel is touched.
                layer = ls.insert_fill(ls.InsertPosition.inside_node(folder, ls.NodeStack.Substack))
                layer.set_name(label)
                layer.active_channels = {ch}
                layer.set_source(ch, cm.Color(1.0, 1.0, 1.0))
                layer.add_mask(ls.MaskBackground.Black)
            self.zone_base(stack, folder)
            ls.set_selected_nodes([layer])
            try:
                ls.set_selection_type(layer, ls.SelectionType.Mask)
            except Exception:
                pass
            self.loading = True
            self.zone_rows[zid][0].setChecked(True)
            self.loading = False
            self.zone(zid)["enabled"] = True
            self.show_zone(zid)
            self.save_state()
            self.status.setText(f"{label}: paint WHITE in the selected mask where the hair grows, black to take it away "
                                "(soft edges thin it out). Press C to view the zone's channel. Update when done.")
        except Exception as e:
            self.status.setText(f"Could not set up the zone: {e}")

    def export_zones(self, size):
        """The painted zones as PNGs (one per zone) for the baker."""
        import substance_painter.export as ex
        stack = ts.get_active_stack()
        out = os.path.join(self.folder(), "zones")
        os.makedirs(out, exist_ok=True)
        maps = []
        folder = self.zone_folder(stack, create=False)
        if folder is None:
            return {}
        self.zone_base(stack, folder)
        # only zones set up as masked fills (Paint); a zone without one has no hair
        want = [zid for zid in self.state["zones"] if self.zone(zid).get("enabled") and self.zone_layer(zid) is not None]
        for zid in want:
            ch = self.zone_channel(stack, zid, create=False)
            if ch is None:
                continue
            maps.append({"fileName": f"zone_{zid}", "channels": [{"destChannel": "L", "srcChannel": "L", "srcMapType": "documentMap",
                                                                  "srcMapName": ch.name.lower()}],
                         "parameters": {"fileFormat": "png", "bitDepth": "8", "dithering": False, "paddingAlgorithm": "passthrough"}})
        if not maps:
            return {}
        cfg = {"exportShaderParams": False, "exportPath": out, "defaultExportPreset": "motifloom_hair_zones",
               "exportPresets": [{"name": "motifloom_hair_zones", "maps": maps}],
               "exportList": [{"rootPath": self.tset()}],
               "exportParameters": [{"parameters": {"sizeLog2": max(9, min(12, int(size).bit_length() - 1))}}]}
        res = ex.export_project_textures(cfg)
        files = {}
        for v in (res.textures or {}).values():
            for f in v:
                b = os.path.splitext(os.path.basename(f))[0]
                for zid in want:
                    if b.endswith(f"zone_{zid}"):
                        files[zid] = f
        return files

    # -- the Hair Groom view ---------------------------------------------------------------------
    def groom_zone(self, zid):
        """Open the Hair Groom view on this zone: the model, the painted zones and their settings
        go to exports/_painter_hair/<model>/ for it; its grooms come back to groom/<zone>.bin."""
        if not project.is_open() or self.info is None:
            self.status.setText("Open a project first.")
            return
        if self.zone_layer(zid) is None:
            self.status.setText("Press Paint beside the zone and paint where the hair grows first, then Groom….")
            return
        try:
            self.status.setText("Hair groom: getting the model and the zones ready…")
            QtWidgets.QApplication.processEvents()
            self.zone(zid)["enabled"] = True
            self.zone_files = self.export_zones(int(self.size.currentText()))
            self.mesh(fresh=True)
            folder = self.folder()
            g = os.path.join(folder, "groom")
            os.makedirs(g, exist_ok=True)
            zones = []
            for z in self.info["zones"]:
                k = z["id"]
                if k in self.zone_files and self.zone(k).get("enabled"):
                    zones.append({"id": k, "label": z["label"], "preset": self.zone(k)["preset"], "settings": self.zone(k)["settings"],
                                  "mask": os.path.relpath(self.zone_files[k], folder).replace(os.sep, "/")})
            sess = {"project": os.path.splitext(os.path.basename(project.file_path() or project.name() or "project"))[0],
                    "textureSet": self.tset(), "heightCM": self.state.get("heightCM", 0), "colour": self.state["colour"], "zones": zones}
            with open(os.path.join(g, "session.json"), "w", encoding="utf-8") as f:
                json.dump(sess, f, indent=1)
            if g not in self.groom_watch.directories():
                self.groom_watch.addPath(g)
            bj = os.path.join(g, "bake.json")
            self.groom_seen = os.path.getmtime(bj) if os.path.exists(bj) else 0
            port = 8766
            if not _hair_server(port):
                self.start_server(port)
            url = f"http://127.0.0.1:{port}/app/hairgroom.html?d={os.path.basename(folder)}&zone={zid}"
            if not _app_window(url):
                QtGui.QDesktopServices.openUrl(QtCore.QUrl(url))
            self.status.setText("Grooming in the Hair Groom window. Send to Painter there bakes it onto the hair layer.")
        except Exception as e:
            self.status.setText(f"Hair groom: {e}")

    def start_server(self, port):
        """Motif Loom's local server on its own port (it serves the groom view and saves grooms)."""
        root = _root()
        py = shutil.which("python") or shutil.which("py")
        if not py:
            raise RuntimeError("Python is needed to run the groom view (python.org).")
        QtCore.QProcess.startDetached(py, ["-I", os.path.join(root, "serve.py"), str(port), "--no-browser"], root)
        for _ in range(60):
            if _hair_server(port):
                return
            QtWidgets.QApplication.processEvents()
            time.sleep(0.1)
        raise RuntimeError(f"The groom server did not start on port {port}.")

    def groom_sent(self, _path=None):
        """The groom view pressed Send to Painter: bake with the grooms."""
        try:
            bj = os.path.join(self.folder(), "groom", "bake.json")
            t = os.path.getmtime(bj) if os.path.exists(bj) else 0
        except Exception:
            return
        if t <= self.groom_seen:
            return
        self.groom_seen = t
        self.status.setText("Hair: baking the groom…")
        self.bake(read=not getattr(self, "zone_files", None))

    # -- baking --------------------------------------------------------------------------------
    def server(self):
        root = _root()
        code = tuple(os.path.getmtime(os.path.join(root, *p)) for p in (("tools", "hair_bake.mjs"), ("app", "hair.js"), ("app", "hair_anatomy.js"), ("tools", "seams.mjs")))
        if self.srv is not None and self.srv.state() != QtCore.QProcess.NotRunning and code == getattr(self, "srv_code", None):
            return self.srv
        if self.srv is not None:
            try:
                self.srv.readyReadStandardOutput.disconnect()
                self.srv.kill()
            except Exception:
                pass
        self.srv_code = code
        self.srv = QtCore.QProcess(self)
        self.srv.setWorkingDirectory(os.path.join(root, "tools"))
        self.srv.readyReadStandardOutput.connect(self.reply)
        self.srv.start(_node(), ["hair_bake.mjs", "--serve"])
        self.srv.waitForStarted(10000)
        self.buf = b""
        return self.srv

    def bake(self, read=False):
        if not project.is_open() or self.info is None:
            return
        try:
            if read or not getattr(self, "zone_files", None):
                self.status.setText("Hair: reading your painted zones…")
                QtWidgets.QApplication.processEvents()
                self.zone_files = self.export_zones(int(self.size.currentText()))
            mesh = self.mesh(fresh=read)
        except Exception as e:
            self.status.setText(f"Hair: {e}")
            return
        zones = []
        for zid, z in self.state["zones"].items():
            if z.get("enabled") and zid in self.zone_files:
                gfile = os.path.join(self.folder(), "groom", f"{zid}.bin")
                zones.append({"id": zid, "preset": z["preset"], "settings": z["settings"], "mask": {"file": self.zone_files[zid], "channel": 0},
                              **({"groom": gfile} if os.path.exists(gfile) else {}),
                              **({"guides": gfile[:-4] + ".guides.json"} if os.path.exists(gfile[:-4] + ".guides.json") else {})})
        if not zones:
            self.status.setText("Turn a zone on and paint it (Paint beside it), then Update.")
            return
        s = {"size": int(self.size.currentText()), "mesh": mesh, "textureSet": self.tset(), "colour": self.state["colour"],
             "seed": self.state.get("seed", 1), "heightCM": self.state.get("heightCM", 0), "zones": zones}
        if self.busy is not None:
            self.queued = s
            return
        self.send(s)

    def send(self, s):
        try:
            srv = self.server()
        except Exception as e:
            self.status.setText(str(e))
            return
        self.req_id += 1
        self.busy = (self.req_id, s, time.time())
        self.status.setText(f"Hair: baking at {s['size']} px…")
        srv.write((json.dumps({"id": self.req_id, "settings": s, "out": os.path.join(self.folder(), "maps")}) + "\n").encode("utf-8"))

    def reply(self):
        self.buf += bytes(self.srv.readAllStandardOutput())
        while b"\n" in self.buf:
            line, self.buf = self.buf.split(b"\n", 1)
            try:
                res = json.loads(line.decode("utf-8"))
            except ValueError:
                continue
            if res.get("ready") or self.busy is None or res.get("id") != self.busy[0]:
                continue
            _, s, t0 = self.busy
            self.busy = None
            queued, self.queued = self.queued, None
            if queued is not None:
                self.send(queued)
                continue
            try:
                if not res.get("ok"):
                    raise RuntimeError((res.get("error") or "the bake failed").splitlines()[0])
                ta = time.time()
                self.apply(res["maps"])
                hz = (res.get("hairs") or {}).get("zones", {})
                counts = ", ".join(f"{k} {v:,}" for k, v in hz.items())
                tall = (res.get("heightMM") or 0) / 1000
                self.status.setText(f"Hair updated: {s['size']} px in {time.time() - t0:.1f} s (bake {res.get('bakeMs', 0) / 1000:.1f} s). "
                                    f"Hairs: {counts}. The model reads as {tall:.2f} m tall"
                                    + (" (set Character height if that is wrong)." if not s.get("heightCM") else "."))
            except Exception as e:
                self.status.setText(f"Hair: could not bake: {e}")

    def hair_group(self, stack):
        for n in ls.get_root_layer_nodes(stack):
            if n.get_name() == GROUP:
                return n
        g = ls.insert_group(ls.InsertPosition.from_textureset_stack(stack))
        g.set_name(GROUP)
        return g

    def hair_layer(self, stack):
        g = self.hair_group(stack)
        for c in g.sub_layers():
            if isinstance(c, ls.FillLayerNode) and c.get_name() == "Hair":
                return c
        f = ls.insert_fill(ls.InsertPosition.inside_node(g, ls.NodeStack.Substack))
        f.set_name("Hair")
        return f

    def shadow_layer(self, stack):
        """The skin shadow (follicles tinting the skin under short hair), under the hair: colour
        only, so it never changes the skin's roughness or normals."""
        g = self.hair_group(stack)
        hair = self.hair_layer(stack)
        for c in g.sub_layers():
            if isinstance(c, ls.FillLayerNode) and c.get_name() == SHADOW:
                return c
        f = ls.insert_fill(ls.InsertPosition.below_node(hair))
        f.set_name(SHADOW)
        return f

    def masked(self, fill, name, rid):
        """fill's mask: black, with one fill effect showing the map rid (made once, then kept)."""
        if not fill.has_mask():
            fill.add_mask(ls.MaskBackground.Black)
        effs = [e for e in fill.mask_effects() if e.get_name() == name]
        if len(effs) != 1 or getattr(effs[0].get_source(), "resource_id", None) != rid:
            for e in effs:
                ls.delete_node(e)
            eff = ls.insert_fill(ls.InsertPosition.inside_node(fill, ls.NodeStack.Mask))
            eff.set_name(name)
            eff.set_source(None, rid)

    def resource(self, fill, key, path):
        """A map as a project resource: imported once, then reloaded when the file is rewritten."""
        old = self.res_ids.get((fill.uid(), key))
        if old is not None and old[0] == os.path.normcase(path):
            return old[1], True
        r = resource.import_project_resource(path, resource.Usage.TEXTURE, name=f"MotifLoomHair_{key}", group="Motif Loom Hair")
        self.res_ids[(fill.uid(), key)] = (os.path.normcase(path), r.identifier())
        return r.identifier(), False

    def apply(self, maps):
        stack = ts.get_active_stack()
        fill = self.hair_layer(stack)
        reload = []
        # Channels first: changing them resets the layer's sources to plain colours.
        want = {c for k in ("BaseColor", "Normal", "Roughness") for c in CHANNELS[k] if stack.has_channel(c)}
        try:
            if set(fill.active_channels) != want:
                fill.active_channels = want
        except Exception:
            pass
        for key in ("BaseColor", "Normal", "Roughness"):
            ch = next((c for c in CHANNELS[key] if stack.has_channel(c)), None)
            if ch is None or key not in maps:
                continue
            rid, same = self.resource(fill, key, maps[key])
            if same:
                reload.append(rid)
            try:
                cur = getattr(fill.get_source(ch), "resource_id", None)
            except Exception:
                cur = None
            if cur != rid:
                fill.set_source(ch, rid)
        # The hair's own opacity as the layer's mask, so the skin shows between hairs.
        rid, same = self.resource(fill, "Opacity", maps["Opacity"])
        if same:
            reload.append(rid)
        try:
            self.masked(fill, "Hair opacity", rid)
        except Exception as e:
            self.status.setText(f"Hair: could not set the opacity mask: {e}")
        # The skin shadow, apart and under the hair: base colour only.
        if "Shadow" in maps and "ShadowColor" in maps:
            try:
                sh = self.shadow_layer(stack)
                bc = next((c for c in CHANNELS["BaseColor"] if stack.has_channel(c)), None)
                if bc is not None:
                    if set(sh.active_channels) != {bc}:
                        sh.active_channels = {bc}
                    rid, same = self.resource(sh, "ShadowColor", maps["ShadowColor"])
                    if same:
                        reload.append(rid)
                    if getattr(sh.get_source(bc), "resource_id", None) != rid:
                        sh.set_source(bc, rid)
                    rid, same = self.resource(sh, "Shadow", maps["Shadow"])
                    if same:
                        reload.append(rid)
                    self.masked(sh, "Shadow strength", rid)
            except Exception as e:
                self.status.setText(f"Hair: could not set the skin shadow: {e}")
        if reload:
            try:
                resource.reload_modified_resources_async(resource.ResourcesListFilter(reload))
            except Exception:
                pass


def project_events(panel):
    try:
        import substance_painter.event as ev
        ev.DISPATCHER.connect(ev.ProjectOpened, lambda e: panel.read_state())
        ev.DISPATCHER.connect(ev.TextureStateEvent, lambda e: None)
    except Exception:
        pass


def _hair_server(port):
    """True when a Motif Loom server that knows the Hair Groom view answers on port."""
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=0.3):
            pass
    except OSError:
        return False
    try:
        import urllib.request
        req = urllib.request.Request(f"http://127.0.0.1:{port}/api/hairgroom/ping", data=b"{}", method="POST")
        with urllib.request.urlopen(req, timeout=1.5) as r:
            return r.status == 200
    except Exception:
        return False


def _app_window(url):
    """The groom view in its own window (Edge or Chrome as an app: no tabs or address bar); it
    needs the GPU, which Painter's own web view lacks. False when neither browser is found."""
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


_dock = None


def start_plugin():
    global _dock
    _dock = ui.add_dock_widget(HairPanel())


def close_plugin():
    global _dock
    if _dock is not None:
        try:
            ui.delete_ui_element(_dock)
        except Exception:
            pass
    _dock = None


if __name__ == "__main__":
    start_plugin()
