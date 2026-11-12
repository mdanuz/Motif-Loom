"""Import a Motif Loom export folder into Unreal Engine 5 and build its materials.

In the Unreal Editor (Python Editor Script Plugin enabled): Tools > Execute Python Script,
or from the Output Log's Python console:

    import unreal_motifloom as ml
    ml.build(r"C:/.../exports/Rosette_Embroidery", "/Game/MotifLoom")

Creates, under <dest>/<name>/:
  * the textures, with the right sRGB, compression and normal settings
    (OpenGL normal maps get "Flip Green Channel", since Unreal expects DirectX);
  * M_<name>: the material straight from the maps (BaseColor, Normal, ORM, Opacity);
  * M_<name>_Recolour and MI_<name>_Recolour: the colour is rebuilt from ColorMask and Shade, and
    the four palette colours are parameters (Ground, Ink, FillA, FillB) you change per instance:
        flat   = Ground*(1-R-G-B) + Ink*R + FillA*G + FillB*B
        flat   = lerp(Grout, flat, ColorMask.A)        (not for cut-out materials)
        colour = flat * pow(2*Shade, 2.2)
Cut-out materials (lace, patches, trims) are set to Masked and two-sided.
Tested headless on Unreal Engine 5.6 (assets, settings and graph wiring); not viewed in a lit viewport.
"""
import glob
import json
import os

import unreal

AT = unreal.AssetToolsHelpers.get_asset_tools()
MEL = unreal.MaterialEditingLibrary
EAL = unreal.EditorAssetLibrary


def _lin(hexstr):
    h = hexstr.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
    return unreal.LinearColor(c[0], c[1], c[2], 1.0)


def _import(paths, dest):
    tasks = []
    for p in paths:
        t = unreal.AssetImportTask()
        t.filename, t.destination_path = p, dest
        t.automated, t.save, t.replace_existing = True, True, True
        tasks.append(t)
    AT.import_asset_tasks(tasks)
    out = {}
    for t in tasks:
        for obj_path in t.imported_object_paths:
            out[os.path.basename(t.filename)] = unreal.load_asset(obj_path)
    return out


def _sample(mat, tex, kind, x, y):
    e = MEL.create_material_expression(mat, unreal.MaterialExpressionTextureSample, x, y)
    e.texture = tex
    e.sampler_type = {"color": unreal.MaterialSamplerType.SAMPLERTYPE_COLOR,
                      "linear": unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR,
                      "normal": unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL,
                      "masks": unreal.MaterialSamplerType.SAMPLERTYPE_MASKS}[kind]
    return e


def _new_material(name, dest, cut):
    path = f"{dest}/{name}"
    if EAL.does_asset_exist(path):
        EAL.delete_asset(path)
    mat = AT.create_asset(name, dest, unreal.Material, unreal.MaterialFactoryNew())
    if cut:
        mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_MASKED)
        mat.set_editor_property("two_sided", True)
    return mat


def _common(mat, tex, cut):
    """Normal, ORM and opacity, shared by both materials."""
    n = tex.get("Normal")
    if n:
        e = _sample(mat, n, "normal", -600, 200)
        MEL.connect_material_property(e, "RGB", unreal.MaterialProperty.MP_NORMAL)
    orm = tex.get("ORM")
    if orm:
        e = _sample(mat, orm, "masks", -600, 450)
        MEL.connect_material_property(e, "R", unreal.MaterialProperty.MP_AMBIENT_OCCLUSION)
        MEL.connect_material_property(e, "G", unreal.MaterialProperty.MP_ROUGHNESS)
        MEL.connect_material_property(e, "B", unreal.MaterialProperty.MP_METALLIC)
    op = tex.get("Opacity")
    if cut and op:
        e = _sample(mat, op, "masks", -600, 700)
        MEL.connect_material_property(e, "R", unreal.MaterialProperty.MP_OPACITY_MASK)


def build(folder, dest="/Game/MotifLoom"):
    folder = os.path.abspath(folder)
    name = os.path.basename(folder)
    meta = {}
    js = glob.glob(os.path.join(folder, "*_project.json"))
    if js:
        with open(js[0]) as f:
            meta = json.load(f)
    exp = meta.get("export", {})
    gl = exp.get("normal", meta.get("normalFormat", "directx")) == "opengl"
    cut = bool(exp.get("cut")) or bool(glob.glob(os.path.join(folder, "T_*_Opacity.png")))
    dest = f"{dest}/{name}"

    files = sorted(glob.glob(os.path.join(folder, "T_*.png")))
    imported = _import(files, dest)
    tex = {}
    for fname, asset in imported.items():
        suffix = fname[:-4].split("_")[-1]
        tex[suffix] = asset
        if suffix == "BaseColor":
            continue
        asset.set_editor_property("srgb", False)
        if suffix == "Normal":
            asset.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
            asset.set_editor_property("flip_green_channel", gl)
        elif suffix in ("ORM", "ColorMask", "Wear"):
            asset.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_MASKS)
        else:
            asset.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_GRAYSCALE)
        EAL.save_loaded_asset(asset)

    report = {"textures": sorted(tex), "flip_green": gl, "masked": cut}

    # 1. Straight material.
    m = _new_material(f"M_{name}", dest, cut)
    if tex.get("BaseColor"):
        e = _sample(m, tex["BaseColor"], "color", -600, -50)
        MEL.connect_material_property(e, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)
    _common(m, tex, cut)
    MEL.recompile_material(m)
    EAL.save_loaded_asset(m)
    report["M"] = m.get_path_name()

    # 2. Recolour material and an instance carrying the exported palette.
    if tex.get("ColorMask") and tex.get("Shade"):
        r = _new_material(f"M_{name}_Recolour", dest, cut)
        cm = _sample(r, tex["ColorMask"], "masks", -1400, -300)
        sh = _sample(r, tex["Shade"], "masks", -1400, 0)
        pal = meta.get("palette") or ["#808080"] * 4
        params = []
        for k, label in enumerate(("Ground", "Ink", "FillA", "FillB")):
            p = MEL.create_material_expression(r, unreal.MaterialExpressionVectorParameter, -1100, -700 + 120 * k)
            p.set_editor_property("parameter_name", label)
            p.set_editor_property("default_value", _lin(pal[k]))
            params.append(p)
        # ground weight = saturate(1 - (R + G + B))
        add1 = MEL.create_material_expression(r, unreal.MaterialExpressionAdd, -1100, -250)
        MEL.connect_material_expressions(cm, "R", add1, "A"); MEL.connect_material_expressions(cm, "G", add1, "B")
        add2 = MEL.create_material_expression(r, unreal.MaterialExpressionAdd, -950, -250)
        MEL.connect_material_expressions(add1, "", add2, "A"); MEL.connect_material_expressions(cm, "B", add2, "B")
        one_minus = MEL.create_material_expression(r, unreal.MaterialExpressionOneMinus, -800, -250)
        MEL.connect_material_expressions(add2, "", one_minus, "")
        gw = MEL.create_material_expression(r, unreal.MaterialExpressionSaturate, -650, -250)
        MEL.connect_material_expressions(one_minus, "", gw, "")
        weights = [(gw, ""), (cm, "R"), (cm, "G"), (cm, "B")]
        acc = None
        for k in range(4):
            mul = MEL.create_material_expression(r, unreal.MaterialExpressionMultiply, -500, -700 + 120 * k)
            MEL.connect_material_expressions(params[k], "", mul, "A")
            MEL.connect_material_expressions(weights[k][0], weights[k][1], mul, "B")
            if acc is None:
                acc = mul
            else:
                a = MEL.create_material_expression(r, unreal.MaterialExpressionAdd, -350, -700 + 120 * k)
                MEL.connect_material_expressions(acc, "", a, "A"); MEL.connect_material_expressions(mul, "", a, "B")
                acc = a
        if not cut:
            g = MEL.create_material_expression(r, unreal.MaterialExpressionVectorParameter, -500, -850)
            g.set_editor_property("parameter_name", "Grout")
            gr = exp.get("grout", [0.64, 0.62, 0.58])
            g.set_editor_property("default_value", _lin("#" + "".join(f"{int(v * 255):02x}" for v in gr)))
            lerp = MEL.create_material_expression(r, unreal.MaterialExpressionLinearInterpolate, -200, -500)
            MEL.connect_material_expressions(g, "", lerp, "A"); MEL.connect_material_expressions(acc, "", lerp, "B")
            MEL.connect_material_expressions(cm, "A", lerp, "Alpha")
            acc = lerp
        # Shade: stored halved in display space, so linear factor = (2 * Shade) ^ 2.2.
        two = MEL.create_material_expression(r, unreal.MaterialExpressionMultiply, -1100, 50)
        two.set_editor_property("const_b", 2.0)
        MEL.connect_material_expressions(sh, "R", two, "A")
        pw = MEL.create_material_expression(r, unreal.MaterialExpressionPower, -950, 50)
        pw.set_editor_property("const_exponent", 2.2)
        MEL.connect_material_expressions(two, "", pw, "Base")
        fin = MEL.create_material_expression(r, unreal.MaterialExpressionMultiply, -100, -300)
        MEL.connect_material_expressions(acc, "", fin, "A"); MEL.connect_material_expressions(pw, "", fin, "B")
        MEL.connect_material_property(fin, "", unreal.MaterialProperty.MP_BASE_COLOR)
        _common(r, tex, cut)
        MEL.recompile_material(r)
        EAL.save_loaded_asset(r)
        mi_name = f"MI_{name}_Recolour"
        if EAL.does_asset_exist(f"{dest}/{mi_name}"):
            EAL.delete_asset(f"{dest}/{mi_name}")
        mi = AT.create_asset(mi_name, dest, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
        MEL.set_material_instance_parent(mi, r)
        for k, label in enumerate(("Ground", "Ink", "FillA", "FillB")):
            MEL.set_material_instance_vector_parameter_value(mi, label, _lin(pal[k]))
        EAL.save_loaded_asset(mi)
        report["M_Recolour"] = r.get_path_name()
        report["MI"] = mi.get_path_name()
        report["recolour_nodes"] = MEL.get_num_material_expressions(r)
    return report
