// Motif Loom importer for Unity (Built-in or URP).
//
// Put this file in any Editor folder of your project. Then:
//   Assets > Motif Loom > Import Export Folder…   copies a Motif Loom export into
//       Assets/MotifLoom/<name>/, sets each texture's import settings, builds the
//       metallic/smoothness map Unity expects from ORM, and creates a Lit material.
//   Assets > Motif Loom > Recolour…                bakes a new BaseColor from ColorMask and Shade
//       with four colours you pick, using the same maths as the Studio:
//         flat   = ground*(1-R-G-B) + ink*R + fillA*G + fillB*B
//         flat   = lerp(grout, flat, ColorMask.a)   (not for cut-out materials)
//         colour = flat * Shade * 2                  (in display space)
//
// Unity uses OpenGL normals. DirectX exports get "Flip Green Channel" on Unity 2022.2 or newer;
// on older versions, export with Normal format set to OpenGL instead.
//
// NOT TESTED: Unity was not available when this was written.

using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

public static class MotifLoomImporter
{
    [MenuItem("Assets/Motif Loom/Import Export Folder…")]
    public static void ImportFolder()
    {
        string src = EditorUtility.OpenFolderPanel("Motif Loom export folder", "", "");
        if (string.IsNullOrEmpty(src)) return;
        string name = Path.GetFileName(src);
        string dest = $"Assets/MotifLoom/{name}";
        Directory.CreateDirectory(dest);
        foreach (var f in Directory.GetFiles(src).Where(p => p.EndsWith(".png") || p.EndsWith(".json")))
            File.Copy(f, Path.Combine(dest, Path.GetFileName(f)), true);
        AssetDatabase.Refresh();

        string meta = Directory.GetFiles(dest, "*_project.json").FirstOrDefault();
        bool directX = meta == null || File.ReadAllText(meta).Contains("\"normal\": \"directx\"");
        bool cut = File.Exists(Path.Combine(dest, $"T_{name}_Opacity.png"));

        foreach (string png in Directory.GetFiles(dest, "T_*.png"))
        {
            var ti = (TextureImporter)AssetImporter.GetAtPath(png.Replace('\\', '/'));
            string suffix = Path.GetFileNameWithoutExtension(png).Split('_').Last();
            ti.sRGBTexture = suffix == "BaseColor";
            ti.alphaIsTransparency = suffix == "BaseColor" && cut;
            if (suffix == "Normal")
            {
                ti.textureType = TextureImporterType.NormalMap;
#if UNITY_2022_2_OR_NEWER
                ti.flipGreenChannel = directX;
#endif
            }
            ti.SaveAndReimport();
        }

        // Unity's Lit shaders read metallic from R and smoothness from A.
        string ormPath = $"{dest}/T_{name}_ORM.png", msPath = $"{dest}/T_{name}_MetallicSmoothness.png";
        Texture2D ms = null;
        if (File.Exists(ormPath))
        {
            var orm = Readable(ormPath);
            var px = orm.GetPixels();
            for (int i = 0; i < px.Length; i++) px[i] = new Color(px[i].b, 0, 0, 1 - px[i].g);
            ms = new Texture2D(orm.width, orm.height, TextureFormat.RGBA32, true, true);
            ms.SetPixels(px); ms.Apply();
            File.WriteAllBytes(msPath, ms.EncodeToPNG());
            AssetDatabase.ImportAsset(msPath);
            var ti = (TextureImporter)AssetImporter.GetAtPath(msPath);
            ti.sRGBTexture = false; ti.SaveAndReimport();
        }

        bool urp = GraphicsSettings.currentRenderPipeline != null;
        var mat = new Material(Shader.Find(urp ? "Universal Render Pipeline/Lit" : "Standard"));
        string mainTex = urp ? "_BaseMap" : "_MainTex";
        mat.SetTexture(mainTex, Load($"{dest}/T_{name}_BaseColor.png"));
        var nrm = Load($"{dest}/T_{name}_Normal.png");
        if (nrm) { mat.SetTexture("_BumpMap", nrm); mat.EnableKeyword("_NORMALMAP"); }
        if (File.Exists(msPath)) { mat.SetTexture("_MetallicGlossMap", Load(msPath)); mat.EnableKeyword(urp ? "_METALLICSPECGLOSSMAP" : "_METALLICGLOSSMAP"); }
        var ao = Load($"{dest}/T_{name}_AO.png");
        if (ao) { mat.SetTexture("_OcclusionMap", ao); mat.EnableKeyword("_OCCLUSIONMAP"); }
        if (cut)
        {
            if (urp) { mat.SetFloat("_AlphaClip", 1); mat.EnableKeyword("_ALPHATEST_ON"); mat.SetFloat("_Cull", 0); }
            else { mat.SetFloat("_Mode", 1); mat.EnableKeyword("_ALPHATEST_ON"); mat.renderQueue = 2450; }
        }
        AssetDatabase.CreateAsset(mat, $"{dest}/M_{name}.mat");
        AssetDatabase.SaveAssets();
        Selection.activeObject = mat;
        Debug.Log($"Motif Loom: imported {name} ({(urp ? "URP" : "Built-in")}, normals {(directX ? "DirectX, flipped" : "OpenGL")}).");
    }

    static Texture2D Load(string path) => AssetDatabase.LoadAssetAtPath<Texture2D>(path);

    static Texture2D Readable(string path)
    {
        var t = new Texture2D(2, 2, TextureFormat.RGBA32, false, true);
        t.LoadImage(File.ReadAllBytes(path));
        return t;
    }

    public static void Recolour(string folder, Color ground, Color ink, Color fillA, Color fillB)
    {
        string name = Path.GetFileName(folder);
        var cm = Readable($"{folder}/T_{name}_ColorMask.png").GetPixels();
        var sh = Readable($"{folder}/T_{name}_Shade.png").GetPixels();
        bool cut = File.Exists($"{folder}/T_{name}_Opacity.png");
        var grout = new Color(0.64f, 0.62f, 0.58f);
        var size = Readable($"{folder}/T_{name}_Shade.png");
        var outPx = new Color[cm.Length];
        for (int i = 0; i < cm.Length; i++)
        {
            Color m = cm[i];
            float g = Mathf.Clamp01(1 - m.r - m.g - m.b);
            Color flat = ground * g + ink * m.r + fillA * m.g + fillB * m.b;
            if (!cut) flat = Color.Lerp(grout, flat, m.a);
            float s = sh[i].r * 2;
            outPx[i] = new Color(Mathf.Clamp01(flat.r * s), Mathf.Clamp01(flat.g * s), Mathf.Clamp01(flat.b * s), cut ? m.a : 1);
        }
        var tex = new Texture2D(size.width, size.height, TextureFormat.RGBA32, false);
        tex.SetPixels(outPx); tex.Apply();
        string path = $"{folder}/T_{name}_BaseColor_Recoloured.png";
        File.WriteAllBytes(path, tex.EncodeToPNG());
        AssetDatabase.ImportAsset(path);
        Debug.Log($"Motif Loom: wrote {path}");
    }
}

public class MotifLoomRecolourWindow : EditorWindow
{
    string folder = "";
    Color ground = new Color(0.08f, 0.19f, 0.37f), ink = new Color(0.88f, 0.72f, 0.31f), fillA = new Color(0.15f, 0.33f, 0.6f), fillB = new Color(0.05f, 0.13f, 0.26f);

    [MenuItem("Assets/Motif Loom/Recolour…")]
    static void Open() => GetWindow<MotifLoomRecolourWindow>("Motif Loom Recolour");

    void OnGUI()
    {
        EditorGUILayout.LabelField("Imported folder (Assets/MotifLoom/<name>)");
        folder = EditorGUILayout.TextField(folder);
        ground = EditorGUILayout.ColorField("Ground", ground);
        ink = EditorGUILayout.ColorField("Ink", ink);
        fillA = EditorGUILayout.ColorField("Fill A", fillA);
        fillB = EditorGUILayout.ColorField("Fill B", fillB);
        if (GUILayout.Button("Bake recoloured BaseColor") && Directory.Exists(folder))
            MotifLoomImporter.Recolour(folder, ground, ink, fillA, fillB);
    }
}
