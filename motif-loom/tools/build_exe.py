"""Build MotifLoom.exe, a double-click launcher for the Studio.

    <build venv python> tools/build_exe.py

Needs a Python with pyinstaller, numpy and pillow (kept apart in ../.build/venv). Writes
MotifLoom.exe into the folder above motif-loom/. The exe holds Python and the server code; the
app files and your data stay on disk in motif-loom/, so edits, reviews and exports work as before.
"""
import os
import subprocess
import sys

from PIL import Image, ImageDraw

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)          # motif-loom
top = os.path.dirname(root)           # the folder that holds motif-loom
work = os.path.join(top, ".build")
os.makedirs(work, exist_ok=True)


def icon(path):
    """The Studio's mark: a rounded square in four quarters, gold and brown."""
    S = 256
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle((8, 8, S - 8, S - 8), radius=44, fill=255)
    q = Image.new("RGBA", (S, S))
    d = ImageDraw.Draw(q)
    gold, brown = (217, 164, 65, 255), (122, 58, 30, 255)
    h = S // 2
    d.rectangle((h, 0, S, h), fill=gold); d.rectangle((h, h, S, S), fill=brown)
    d.rectangle((0, h, h, S), fill=gold); d.rectangle((0, 0, h, h), fill=brown)
    # A small ring in the middle, like the rosettes in the book.
    d.ellipse((h - 46, h - 46, h + 46, h + 46), outline=(239, 230, 210, 255), width=12)
    im.paste(q, (0, 0), mask)
    im.save(path, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])


ico = os.path.join(root, "app", "motifloom.ico")
icon(ico)
cmd = [sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--onefile", "--console",
       "--name", "MotifLoom", "--icon", ico,
       "--paths", root, "--hidden-import", "import_art", "--hidden-import", "vectrace",
       "--hidden-import", "cells", "--hidden-import", "gen_patterns", "--hidden-import", "gen_world", "--hidden-import", "gen_seasons",
       "--hidden-import", "gen_carpets", "--hidden-import", "gen_carpets_world",
       "--exclude-module", "tkinter", "--exclude-module", "matplotlib",
       "--distpath", top, "--workpath", os.path.join(work, "work"), "--specpath", work,
       os.path.join(root, "serve.py")]
subprocess.run(cmd, check=True)
print("built", os.path.join(top, "MotifLoom.exe"))
