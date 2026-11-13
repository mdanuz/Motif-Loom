"""Build a Blender material from a Motif Loom export folder.

In Blender's Scripting tab, or from the command line:

    blender --python tools/blender_motifloom.py -- <export folder> [--recolour] [--object NAME]

or, from Python inside Blender:

    import blender_motifloom as ml
    ml.build("C:/.../exports/Rosette_Embroidery", recolour=True)

The material uses BaseColor, Normal, ORM (or Roughness/Metallic/AO), Height (as bump) and
Opacity when present. With recolour=True it rebuilds the colour from ColorMask and Shade and
exposes the palette colours as RGB nodes you can change, the same maths as the engines:

    flat   = ground*(1-R-G-B) + ink*R + fillA*G + fillB*B
             (+ Ink 2, Fill A 2, Fill B 2 from ColorMask2 and set 3 from ColorMask3, when exported;
              their weights also come off the ground)
    flat   = mix(grout, flat, ColorMask.A)        (only when the material is not cut out)
    colour = flat * Shade * 2

DirectX normal maps get their green channel flipped, since Blender expects OpenGL.
Tested with Blender 5.1 (Cycles render of the GL, DX, recolour and lace cases).
"""
import glob
import json
import os
import sys

import bpy


def _hex(h):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]  # RGB nodes are linear
    return (*lin, 1.0)


def _find(folder, suffix):
    hits = glob.glob(os.path.join(folder, f"T_*_{suffix}.png"))
    return hits[0] if hits else None


def build(folder, recolour=False, obj=None, bump=0.25, name=None):
    folder = os.path.abspath(folder)
    meta = {}
    js = glob.glob(os.path.join(folder, "*_project.json"))
    if js:
        with open(js[0]) as f:
            meta = json.load(f)
    exp = meta.get("export", {})
    normal_fmt = exp.get("normal", meta.get("normalFormat", "directx"))
    name = name or "ML_" + os.path.basename(folder)

    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    if not getattr(mat, "use_nodes", True):
        mat.use_nodes = True  # always on in Blender 5+
    nt = mat.node_tree
    nt.nodes.clear()
    N, L = nt.nodes, nt.links
    out = N.new("ShaderNodeOutputMaterial"); out.location = (900, 0)
    bsdf = N.new("ShaderNodeBsdfPrincipled"); bsdf.location = (600, 0)
    L.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    def tex(suffix, colour, y):
        path = _find(folder, suffix)
        if not path:
            return None
        n = N.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(path, check_existing=True)
        n.image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        n.location = (-700, y)
        n.label = suffix
        return n

    base = tex("BaseColor", True, 400)
    cmask, shade = tex("ColorMask", False, 700), tex("Shade", False, 1000)
    if recolour and cmask and shade:
        # Palette colours as editable RGB nodes.
        pal = meta.get("palette") or ["#808080"] * 4
        grout = exp.get("grout", [0.64, 0.62, 0.58])
        # One ColorMask per colour set: R, G, B are that set's ink, fill A and fill B.
        masks = [cmask] + [m for m in (tex("ColorMask2", False, 1300), tex("ColorMask3", False, 1600)) if m]
        zone_w = []
        for j, mk in enumerate(masks):
            sep = N.new("ShaderNodeSeparateColor"); sep.location = (-450, 700 + 300 * j)
            L.new(mk.outputs["Color"], sep.inputs["Color"])
            zone_w += [sep.outputs[0], sep.outputs[1], sep.outputs[2]]
        acc = None
        # ground weight = 1 - (sum of every zone weight)
        total = zone_w[0]
        for i, w in enumerate(zone_w[1:]):
            ad = N.new("ShaderNodeMath"); ad.operation = "ADD"; ad.location = (-250 + 30 * i, 1400)
            L.new(total, ad.inputs[0]); L.new(w, ad.inputs[1])
            total = ad.outputs[0]
        gw = N.new("ShaderNodeMath"); gw.operation = "SUBTRACT"; gw.use_clamp = True; gw.location = (50, 1400)
        gw.inputs[0].default_value = 1.0
        L.new(total, gw.inputs[1])
        weights = [gw.outputs[0]] + zone_w
        labels = ["Ground", "Ink", "Fill A", "Fill B", "Ink 2", "Fill A 2", "Fill B 2", "Ink 3", "Fill A 3", "Fill B 3"]
        for k in range(len(weights)):
            rgb = N.new("ShaderNodeRGB"); rgb.label = labels[k]; rgb.location = (-250, 600 - 120 * k)
            rgb.outputs[0].default_value = _hex(pal[k] if k < len(pal) else pal[1 + (k - 1) % 3])
            sc = N.new("ShaderNodeVectorMath"); sc.operation = "SCALE"; sc.location = (0, 600 - 120 * k)
            L.new(rgb.outputs[0], sc.inputs[0]); L.new(weights[k], sc.inputs["Scale"])
            if acc is None:
                acc = sc.outputs[0]
            else:
                ad = N.new("ShaderNodeVectorMath"); ad.operation = "ADD"; ad.location = (150, 600 - 120 * k)
                L.new(acc, ad.inputs[0]); L.new(sc.outputs[0], ad.inputs[1])
                acc = ad.outputs[0]
        if not exp.get("cut", False):
            g = N.new("ShaderNodeRGB"); g.label = "Grout"; g.location = (150, 1000)
            g.outputs[0].default_value = (*[c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in grout], 1.0)
            mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.location = (300, 700)
            L.new(cmask.outputs["Alpha"], mix.inputs["Factor"])
            L.new(g.outputs[0], mix.inputs["A"]); L.new(acc, mix.inputs["B"])
            acc = mix.outputs["Result"]
        # Shade is stored in display (sRGB) space halved; take it to linear before scaling.
        sh_lin = N.new("ShaderNodeMath"); sh_lin.operation = "POWER"; sh_lin.location = (150, 1150)
        dbl = N.new("ShaderNodeMath"); dbl.operation = "MULTIPLY"; dbl.location = (0, 1150)
        dbl.inputs[1].default_value = 2.0
        L.new(shade.outputs["Color"], dbl.inputs[0])
        L.new(dbl.outputs[0], sh_lin.inputs[0]); sh_lin.inputs[1].default_value = 2.2
        fin = N.new("ShaderNodeVectorMath"); fin.operation = "SCALE"; fin.location = (450, 700)
        L.new(acc, fin.inputs[0]); L.new(sh_lin.outputs[0], fin.inputs["Scale"])
        L.new(fin.outputs[0], bsdf.inputs["Base Color"])
    elif base:
        L.new(base.outputs["Color"], bsdf.inputs["Base Color"])

    orm = tex("ORM", False, 100)
    if orm:
        sep = N.new("ShaderNodeSeparateColor"); sep.location = (-450, 100)
        L.new(orm.outputs["Color"], sep.inputs["Color"])
        L.new(sep.outputs[1], bsdf.inputs["Roughness"])
        L.new(sep.outputs[2], bsdf.inputs["Metallic"])
    else:
        for suffix, socket, y in (("Roughness", "Roughness", 100), ("Metallic", "Metallic", -50)):
            t = tex(suffix, False, y)
            if t:
                L.new(t.outputs["Color"], bsdf.inputs[socket])

    nrm = tex("Normal", False, -250)
    normal_out = None
    if nrm:
        src = nrm.outputs["Color"]
        if normal_fmt == "directx":
            # Flip green: Blender uses the OpenGL convention.
            sp = N.new("ShaderNodeSeparateColor"); sp.location = (-450, -250)
            inv = N.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.location = (-300, -300)
            inv.inputs[0].default_value = 1.0
            cb = N.new("ShaderNodeCombineColor"); cb.location = (-150, -250)
            L.new(src, sp.inputs["Color"]); L.new(sp.outputs[1], inv.inputs[1])
            L.new(sp.outputs[0], cb.inputs[0]); L.new(inv.outputs[0], cb.inputs[1]); L.new(sp.outputs[2], cb.inputs[2])
            src = cb.outputs["Color"]
        nm = N.new("ShaderNodeNormalMap"); nm.location = (100, -250)
        L.new(src, nm.inputs["Color"])
        normal_out = nm.outputs["Normal"]

    height = tex("Height", False, -550)
    if height and bump > 0:
        b = N.new("ShaderNodeBump"); b.location = (350, -400)
        b.inputs["Strength"].default_value = bump
        L.new(height.outputs["Color"], b.inputs["Height"])
        if normal_out:
            L.new(normal_out, b.inputs["Normal"])
        normal_out = b.outputs["Normal"]
    if normal_out:
        L.new(normal_out, bsdf.inputs["Normal"])

    op = tex("Opacity", False, -800)
    if op:
        L.new(op.outputs["Color"], bsdf.inputs["Alpha"])
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "DITHERED"   # EEVEE (4.2+)
        if hasattr(mat, "blend_method"):
            try:
                mat.blend_method = "CLIP"            # older EEVEE
            except TypeError:
                pass

    if obj is not None:
        if obj.data.materials:
            obj.data.materials[0] = mat
        else:
            obj.data.materials.append(mat)
    return mat


if __name__ == "__main__" and "--" in sys.argv:
    args = sys.argv[sys.argv.index("--") + 1:]
    target = None
    if "--object" in args:
        target = bpy.data.objects.get(args[args.index("--object") + 1])
    build(args[0], recolour="--recolour" in args, obj=target or bpy.context.active_object)
