"""Substance 3D Painter plugin: bring a Motif Loom export in as a fill layer.

Install: copy this file into Painter's python/plugins folder (Python > Plugins Folder), then
Python > Reload Plugins and tick "substance_painter_motifloom". A "Motif Loom" menu appears with
"Import export folder…".

With a project open, it imports the folder's maps as project resources and adds a fill layer
to the active texture set, with BaseColor, Normal, Height, Roughness, Metallic, AO and Opacity
assigned to the matching channels (channels the texture set lacks are skipped and listed).
Set the project's normal map format to match the export (DirectX or OpenGL in project.json).

NOT TESTED: Substance Painter was not available when this was written. The API calls follow
the Painter 9/10 Python documentation; if one has changed, the error appears in the Log window.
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

CHANNELS = {
    "BaseColor": ts.ChannelType.BaseColor, "Normal": ts.ChannelType.Normal, "Height": ts.ChannelType.Height,
    "Roughness": ts.ChannelType.Roughness, "Metallic": ts.ChannelType.Metallic,
    "AO": ts.ChannelType.AO, "Opacity": ts.ChannelType.Opacity,
}
_menu = None


def import_folder(folder):
    if not project.is_open():
        raise RuntimeError("Open a project first.")
    stack = ts.get_active_stack()
    fill = ls.insert_fill(ls.InsertPosition.from_textureset_stack(stack))
    fill.set_name("Motif Loom " + os.path.basename(folder))
    used, skipped = [], []
    for suffix, channel in CHANNELS.items():
        hits = glob.glob(os.path.join(folder, f"T_*_{suffix}.png"))
        if not hits:
            continue
        if not stack.has_channel(channel):
            skipped.append(suffix)
            continue
        res = resource.import_project_resource(hits[0], resource.Usage.TEXTURE)
        fill.set_source(channel, res.identifier())
        used.append(suffix)
    meta = glob.glob(os.path.join(folder, "*_project.json"))
    fmt = json.load(open(meta[0])).get("export", {}).get("normal", "?") if meta else "?"
    return {"used": used, "skipped": skipped, "normal_format": fmt}


def _ask():
    folder = QtWidgets.QFileDialog.getExistingDirectory(ui.get_main_window(), "Motif Loom export folder")
    if not folder:
        return
    try:
        r = import_folder(folder)
        msg = f"Imported: {', '.join(r['used'])}."
        if r["skipped"]:
            msg += f" Skipped (no such channel in this texture set): {', '.join(r['skipped'])}."
        msg += f" The export's normals are {r['normal_format']}; make sure the project uses the same."
        QtWidgets.QMessageBox.information(ui.get_main_window(), "Motif Loom", msg)
    except Exception as e:  # report instead of failing silently
        QtWidgets.QMessageBox.warning(ui.get_main_window(), "Motif Loom", str(e))


def start_plugin():
    global _menu
    _menu = QtWidgets.QMenu("Motif Loom", ui.get_main_window())
    _menu.addAction("Import export folder…").triggered.connect(_ask)
    ui.add_menu(_menu)


def close_plugin():
    global _menu
    if _menu:
        ui.delete_ui_element(_menu)
        _menu = None
