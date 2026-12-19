import { knotGrid, realColour, realSurface } from "./rugreal.js";
import { applyGrads } from "./gradients.js";
// Stitch, cloth and relief materials baked from a Motif Loom colour mask.
//
// Every frequency is a whole number of repeats per tile and every blur wraps, so the
// maps tile exactly. All sizes are fractions of the tile, not pixels, so a 1024 preview
// and a 4096 export show the same stitches.

export const GROUND_TYPES = {
  linen: "Linen", aida: "Aida (cross-stitch cloth)", twill: "Silk twill", knit: "Knit (stockinette)", tweed: "Wool tweed",
  tulle: "Tulle net (lace)", bars: "Lace bars (guipure, crochet)", open: "Open (cut out)",
  pile: "Rug pile", mosaic: "Mosaic tiles", glaze: "Glazed ceramic", enamel: "Enamel", metal: "Brushed metal",
  leather: "Leather", wood: "Wood", felt: "Felt", stone: "Stone", smooth: "Smooth",
  fur: "Faux fur", shag: "Shag pile", curly: "Curly locks (sheepskin)", velvet: "Velvet",
  soumak: "Soumak wrap", hooked: "Hooked loops", jute: "Jute basket weave", loop: "Loop pile (Berber)",
  hilo: "High-low (cut and loop)", moss: "Moss",
};
export const ZONE_TYPES = {
  satin: "Satin stitch", wool: "Crewel wool", tatami: "Tatami fill", cross: "Cross-stitch", knit: "Knit colourwork",
  couched: "Couched gold", lacecloth: "Lace cloth stitch", pile: "Rug pile", mosaic: "Mosaic tiles",
  wire: "Metal wire or inlay", enamel: "Enamel", glaze: "Glaze", embossed: "Embossed", incised: "Incised (carved in)",
  felt: "Felt appliqué", raised: "Raised relief", print: "Printed", fur: "Fur", shag: "Shag", curly: "Curly locks", none: "Leave bare",
};
// Which controls make sense for each zone type.
export const ZONE_CONTROLS = {
  pile: ["puff"], fur: ["puff"], shag: ["puff"], curly: ["puff"], mosaic: [], wire: ["puff", "sheen"], enamel: ["puff"], glaze: ["puff"], embossed: ["puff"], incised: ["puff"],
  satin: ["density", "puff", "sheen"], wool: ["density", "puff", "sheen"], knit: ["puff"], lacecloth: ["density", "puff", "sheen"], tatami: ["angle", "density", "puff", "sheen"], cross: ["puff", "sheen"],
  couched: ["density", "puff", "sheen"], felt: ["puff"], raised: ["puff"], print: [], none: [],
};

const G = (type, o = {}) => ({ type, density: 1, puff: 0.5, sheen: 0.1, ...o });
const Z = (type, o = {}) => ({ type, angle: 45, density: 1, puff: 0.6, sheen: 0.7, ...o });

export const MATERIAL_PRESETS = {
  flat: { label: "Flat", hint: "Plain colours with a soft relief. Exports the original four maps.",
    ground: G("smooth"), ink: Z("raised", { puff: 0.7 }), f1: Z("raised", { puff: 0.35 }), f2: Z("raised", { puff: 0.25 }) },
  embroidery: { label: "Embroidery", hint: "Satin-stitch lines and tatami fills on linen.",
    ground: G("linen"), ink: Z("satin", { puff: 0.7 }), f1: Z("tatami", { angle: 45, sheen: 0.5 }), f2: Z("tatami", { angle: -45, sheen: 0.5 }) },
  cross: { label: "Cross-stitch", hint: "Every zone as X stitches on Aida. Best for geometric patterns.",
    ground: G("aida"), ink: Z("cross"), f1: Z("cross"), f2: Z("cross") },
  goldwork: { label: "Goldwork", hint: "Couched metal thread outlines with silk fills on felt.",
    ground: G("felt", { puff: 0.4 }), ink: Z("couched", { sheen: 0.9, puff: 0.7 }), f1: Z("satin", { puff: 0.5 }), f2: Z("tatami", { angle: 0, puff: 0.4 }) },
  applique: { label: "Appliqué", hint: "Felt patches edged with satin stitch.",
    ground: G("linen"), ink: Z("satin", { puff: 0.5, density: 1.2 }), f1: Z("felt", { puff: 0.6 }), f2: Z("felt", { puff: 0.4 }) },
  brocade: { label: "Brocade", hint: "Pattern woven into silk as floating threads, almost flush.",
    ground: G("twill", { puff: 0.35, sheen: 0.3 }), ink: Z("tatami", { angle: 0, density: 1.4, puff: 0.15, sheen: 0.9 }),
    f1: Z("tatami", { angle: 90, density: 1.4, puff: 0.12, sheen: 0.55 }), f2: Z("tatami", { angle: 0, density: 1.4, puff: 0.1, sheen: 0.55 }) },
  knit: { label: "Knitwear", hint: "Fair Isle colourwork: each knit stitch takes one colour. Best for geometric patterns.",
    ground: G("knit", { puff: 0.6 }), ink: Z("knit", { puff: 0.6 }), f1: Z("knit", { puff: 0.6 }), f2: Z("knit", { puff: 0.6 }) },
  crewel: { label: "Crewel wool", hint: "Thick, fuzzy wool embroidery on a wool tweed.",
    ground: G("tweed", { puff: 0.5 }), ink: Z("wool", { puff: 0.8, sheen: 0.12 }), f1: Z("wool", { puff: 0.6, sheen: 0.1 }),
    f2: Z("wool", { puff: 0.5, sheen: 0.1 }) },
  netlace: { label: "Net lace", hint: "Chantilly-style lace: cloth-stitch motifs and a raised cord on a fine tulle net. Pairs with Trim edge.",
    ground: G("tulle", { puff: 0.35, sheen: 0.2 }), ink: Z("satin", { puff: 0.55, density: 1.3, sheen: 0.35 }),
    f1: Z("lacecloth", { puff: 0.35, sheen: 0.25 }), f2: Z("lacecloth", { density: 0.6, puff: 0.25, sheen: 0.2 }) },
  guipure: { label: "Guipure lace", hint: "Heavy raised lace held together by thick bars, with no net. Pairs with Trim edge.",
    ground: G("bars", { puff: 0.6, sheen: 0.3 }), ink: Z("satin", { puff: 0.9, sheen: 0.4 }),
    f1: Z("satin", { puff: 0.7, sheen: 0.35 }), f2: Z("lacecloth", { density: 0.8, puff: 0.45, sheen: 0.25 }) },
  crochet: { label: "Crochet lace", hint: "Chunky matte cotton crochet on an open chain mesh. Pairs with Trim edge.",
    ground: G("bars", { density: 0.7, puff: 0.85, sheen: 0.04 }), ink: Z("wool", { puff: 0.8, sheen: 0.05, density: 0.9 }),
    f1: Z("lacecloth", { density: 0.45, puff: 0.7, sheen: 0.05 }), f2: Z("none") },
  rug: { label: "Rug pile", hint: "Cut-pile carpet: every tuft takes one colour of the pattern.",
    ground: G("pile", { puff: 0.6 }), ink: Z("pile"), f1: Z("pile"), f2: Z("pile") },
  flatweave: { label: "Flat-weave", hint: "Kilim and dhurrie: a flat tapestry weave, the colours packed in as weft across the warp, no pile.",
    ground: G("tweed", { puff: 0.3, sheen: 0.05 }), ink: Z("tatami", { angle: 90, density: 1.6, puff: 0.18, sheen: 0.12 }),
    f1: Z("tatami", { angle: 90, density: 1.6, puff: 0.15, sheen: 0.12 }), f2: Z("tatami", { angle: 90, density: 1.6, puff: 0.15, sheen: 0.12 }) },
  sculpted: { label: "Sculpted pile", hint: "Carved carpet: each zone's tufts are cut to their own height, so the motif stands up from the ground and the lines sink in.",
    ground: G("pile", { puff: 0.6 }), ink: Z("pile", { puff: 0.1 }), f1: Z("pile", { puff: 1 }), f2: Z("pile", { puff: 0.8 }) },
  fur: { label: "Faux fur", hint: "Long hairs in locks, combed one way. Each hair takes the colour under its root, so prints read as printed fur. Set the comb direction, length and curl on the Ground tab.",
    ground: G("fur", { puff: 0.6, angle: 90, curl: 0.3, sheen: 0.35, lengthVar: 0.3, groomed: 0.3, roughness: 0.7 }), ink: Z("fur", { puff: 0.6 }), f1: Z("fur", { puff: 0.6 }), f2: Z("fur", { puff: 0.6 }) },
  plush: { label: "Plush", hint: "Short, dense fur like a teddy bear or a soft toy.",
    ground: G("fur", { puff: 0.18, angle: 90, curl: 0.5, sheen: 0.2, density: 1.3, guard: 0, groomed: 0.5, lift: 0.3, lengthVar: 0.2, clump: 0.4, roughness: 0.8 }), ink: Z("fur", { puff: 0.6 }), f1: Z("fur", { puff: 0.6 }), f2: Z("fur", { puff: 0.6 }) },
  tipped: { label: "Tipped fur", hint: "Long fur with frosted tips and glossy guard hairs over a dense underfur, like silver fox. Set the tip colour on the Ground tab.",
    ground: G("fur", { puff: 0.75, angle: 90, curl: 0.25, sheen: 0.45, guard: 0.7, tip: 0.65, tipColour: "#f3f0ea", lengthVar: 0.4, spread: 0.35, roughness: 0.65 }), ink: Z("fur", { puff: 0.6 }), f1: Z("fur", { puff: 0.6 }), f2: Z("fur", { puff: 0.6 }) },
  shag: { label: "Shag", hint: "Long, loose twisted strands lying every which way, as in a shag rug.",
    ground: G("shag", { puff: 0.6, angle: 90, curl: 0.75, sheen: 0.15, lengthVar: 0.5, whorls: 0.2, spread: 0.4, roughness: 0.85 }), ink: Z("shag", { puff: 0.6 }), f1: Z("shag", { puff: 0.6 }), f2: Z("shag", { puff: 0.6 }) },
  curly: { label: "Curly sheepskin", hint: "Long crimped locks of fine fibre with wispy, frosted ends, as in sheepskin or Mongolian lamb. Crimp sets how tight the curls are; comb or brush the locks to radiate.",
    ground: G("curly", { puff: 0.8, angle: 90, curl: 0.85, sheen: 0.2, tip: 0.35, tipColour: "#eef0f2", tipWidth: 0.3, lengthVar: 0.45, roughness: 0.82 }), ink: Z("curly", { puff: 0.6 }), f1: Z("curly", { puff: 0.6 }), f2: Z("curly", { puff: 0.6 }) },
  velvet: { label: "Velvet", hint: "Dense, short pile with a soft sheen. Crush adds the swirls of crushed velvet.",
    ground: G("velvet", { puff: 0.4, curl: 0.3, sheen: 0.6 }), ink: Z("print"), f1: Z("print"), f2: Z("print") },
  mosaic: { label: "Mosaic", hint: "Glass tesserae set in grout; each tile takes one colour of the pattern.",
    ground: G("mosaic", { puff: 0.6 }), ink: Z("mosaic"), f1: Z("mosaic"), f2: Z("mosaic") },
  cloisonne: { label: "Cloisonné", hint: "Gold wire cells filled with glossy enamel.",
    ground: G("enamel"), ink: Z("wire", { puff: 0.5, sheen: 0.6 }), f1: Z("enamel", { puff: 0.5 }), f2: Z("enamel", { puff: 0.5 }) },
  inlay: { label: "Metal inlay", hint: "Precious metal set flush into brushed steel. Use metal colours.",
    ground: G("metal", { sheen: 0.5 }), ink: Z("wire", { puff: 0.06, sheen: 0.4 }), f1: Z("wire", { puff: 0.04, sheen: 0.3 }), f2: Z("wire", { puff: 0.03, sheen: 0.3 }) },
  leather: { label: "Tooled leather", hint: "Cut lines, raised tooling and darkened edges on grained leather.",
    ground: G("leather", { puff: 0.6 }), ink: Z("incised", { puff: 0.7 }), f1: Z("embossed", { puff: 0.6 }), f2: Z("embossed", { puff: 0.3 }) },
  wood: { label: "Carved wood", hint: "Relief carving in wood grain. Use wood tones; each zone can take its own stain.",
    ground: G("wood", { puff: 0.5, sheen: 0.3 }), ink: Z("incised", { puff: 0.8 }), f1: Z("embossed", { puff: 0.7 }), f2: Z("embossed", { puff: 0.4 }) },
  glazetile: { label: "Glazed tile", hint: "Glossy glazed ceramic with raised tube-lining, crackle and grout between tiles.",
    ground: G("glaze", { tiles: 2 }), ink: Z("raised", { puff: 0.45 }), f1: Z("glaze", { puff: 0.5 }), f2: Z("glaze", { puff: 0.5 }) },
  printed: { label: "Printed cloth", hint: "Pattern dyed into linen, so the weave shows through.",
    ground: G("linen", { puff: 0.6 }), ink: Z("print"), f1: Z("print"), f2: Z("print") },
  stone: { label: "Carved stone", hint: "Raised relief cut from rough stone.",
    ground: G("stone", { puff: 0.6 }), ink: Z("raised", { puff: 0.9 }), f1: Z("raised", { puff: 0.5 }), f2: Z("raised", { puff: 0.3 }) },
  // Rug constructions. Each is a ground whose units (wraps, loops, tufts, sprigs) take one colour
  // each from the pattern, so the zones are "pile": coloured by the ground.
  soumak: { label: "Soumak", hint: "Flat weave with the colours wrapped round the warps, so each row of wraps slants the other way to the last: a fine herringbone rib, no pile. One of the oldest rug weaves.",
    ground: G("soumak", { puff: 0.55 }), ink: Z("pile"), f1: Z("pile"), f2: Z("pile") },
  hooked: { label: "Hooked rug", hint: "Loops of wool or rag strips pulled up through burlap, in uneven rows, with the backing showing between them.",
    ground: G("hooked", { puff: 0.6 }), ink: Z("pile"), f1: Z("pile"), f2: Z("pile") },
  shyrdak: { label: "Felt (shyrdak)", hint: "Central Asian felt rug: shapes cut from coloured felt, fitted together and edged with a twisted cord along the lines.",
    ground: G("felt", { puff: 0.55 }), ink: Z("wool", { puff: 0.9, sheen: 0.05, density: 0.8 }), f1: Z("felt", { puff: 0.6 }), f2: Z("felt", { puff: 0.45 }) },
  jute: { label: "Jute and sisal", hint: "Natural fibre in a chunky basket weave: thick plied cords, a dry hairy surface and a slight lustre. Sets natural fibre colours too.",
    ground: G("jute", { puff: 0.6, sheen: 0.25 }), ink: Z("pile"), f1: Z("pile"), f2: Z("pile"), palette: ["#b8955f", "#4a3524", "#e3d3b0", "#8a6a42"] },
  loop: { label: "Loop pile", hint: "Berber: uncut loops in straight rows, nubbly and hard-wearing, each loop flecked a little lighter or darker.",
    ground: G("loop", { puff: 0.55 }), ink: Z("pile"), f1: Z("pile"), f2: Z("pile") },
  hilo: { label: "High-low", hint: "Cut and loop: the pattern stands up as cut tufts above a ground of low loops, so it reads by texture as much as colour.",
    ground: G("hilo", { puff: 0.6 }), ink: Z("pile"), f1: Z("pile"), f2: Z("pile") },
  viscose: { label: "Viscose silk", hint: "Art silk (viscose or bamboo silk): a fine, dense pile with a strong sheen that lightens and darkens as you move round the rug.",
    ground: G("pile", { puff: 0.45, density: 1.4, silk: true, sheen: 0.75 }), ink: Z("pile"), f1: Z("pile"), f2: Z("pile") },
  moss: { label: "Moss", hint: "Experiment: a living moss rug, soft cushions of tiny sprigs, each zone its own moss. Use greens.",
    ground: G("moss", { puff: 0.65 }), ink: Z("pile"), f1: Z("pile"), f2: Z("pile"), palette: ["#5d7a2e", "#2f4a1c", "#9fae4a", "#7c8f3a"] },
};

// Animal furs: each set from how that coat is built (length, underfur density, guard hairs,
// gloss, crimp, tipped or banded hairs) and carrying its natural colours: ground is the main coat,
// Ink the dark markings (stripes, spots, tips), Fill A the pale parts (chest, belly), Fill B a
// second shade. Each sits in a family (sub: sleek, pattern, long, wool), carries its own Softness
// and Depth, and the patterned ones bring their markings (made in the Painter panel; the groom
// view's Stripe, Ink and Pale tools shape them further).
export const ANIMAL_GROUPS = { sleek: "Sleek and short", pattern: "Patterned", long: "Long and lofty", wool: "Wool and curls" };
const AF = (label, hint, ground, palette, zone = "fur", extra = {}) => ({
  label, hint, group: "animal", palette, ...extra,
  ground: G(ground.type || zone, ground), ink: Z(zone, { puff: 0.6 }), f1: Z(zone, { puff: 0.6 }), f2: Z(zone, { puff: 0.6 }),
});
// mm: the real length of the longest hairs (guard hairs, or the locks), from published hair
// measurements where there are any: domestic cat guard hairs average about 25 mm, tiger 14-23,
// chinchilla up to about 35, red and arctic fox 25-85, wolf and coyote up to 120-150, brown bear
// 60-100, alpaca staples 80-126, mohair grows 20-25 mm a month (about 6 months between shearings).
// The panel starts the fur at this length on any model; furs without it take theirs from puff.
const CAT_COAT = { mm: 25, groomed: 0.3, lengthVar: 0.35, colourVar: 0.3, whorls: 0.08, roughness: 0.7, pelt: 1, clump2: 0.3, stray: 0.02, thick: 0.6, clump: 0.15, puff: 0.2, density: 1.1, guard: 0.5, sheen: 0.35, curl: 0.08, angle: 90, soft: 0.65, depth: 0.4 };
const CAT = (label, hint, g, palette, markings, markScale) =>
  AF(label, hint, { ...CAT_COAT, ...g }, palette, "fur", { sub: "cat", markings, markScale });
export const ANIMAL_PRESETS = {
  // Sleek and short
  a_mink: AF("Mink", "Short, very dense underfur under stiff, glossy guard hairs: the classic sleek fur, deep brown with a high shine.",
    { mm: 15, groomed: 0.5, combed: 0.4, lengthVar: 0.25, spread: 0.2, colourVar: 0.2, roughness: 0.55, pelt: 1, clump2: 0.3, stray: 0.01, thick: 0.8, clump: 0.15, puff: 0.28, density: 1.5, guard: 0.8, sheen: 0.6, curl: 0.05, tip: 0.2, tipColour: "#24160f", angle: 90, soft: 0.45, depth: 0.45 }, ["#4a2f22", "#22150e", "#6b4a36", "#3a241a"], "fur", { sub: "sleek" }),
  a_sable: AF("Sable", "Silky, medium-length fur, lighter and softer than mink, with a few silver-tipped guard hairs.",
    { mm: 22, groomed: 0.35, lengthVar: 0.3, colourVar: 0.3, greys: 0.04, roughness: 0.6, pelt: 1, clump2: 0.35, stray: 0.02, thick: 0.7, clump: 0.25, puff: 0.45, density: 1.3, guard: 0.7, sheen: 0.55, curl: 0.1, tip: 0.3, tipColour: "#cdbca4", angle: 90, soft: 0.6, depth: 0.5 }, ["#3b2a20", "#1f1510", "#5a4232", "#2b1d15"], "fur", { sub: "sleek" }),
  a_seal: AF("Seal", "Very short, flat and stiff, with a wet-look gloss: grey with dark spots.",
    { mm: 7, combed: 0.9, groomed: 0.6, lengthVar: 0.15, spread: 0.1, roughness: 0.4, skinShadow: 0.4, pelt: 1, clump2: 0.15, stray: 0.0, thick: 0.9, clump: 0.1, puff: 0.06, density: 1.8, guard: 0.5, sheen: 0.75, curl: 0, angle: 90, soft: 0.25, depth: 0.25 }, ["#8b8780", "#3b3833", "#a6a29a", "#5a5650"], "fur", { sub: "sleek", markings: "spots", markScale: 4 }),
  a_beaver: AF("Sheared beaver", "Beaver with the guard hairs plucked and the underfur sheared short: a dense, soft, velvety pile.",
    { mm: 8, groomed: 0.9, combed: 0.2, lengthVar: 0.08, spread: 0.2, roughness: 0.75, pelt: 1, clump2: 0.1, stray: 0.0, thick: 0.6, clump: 0.05, puff: 0.08, density: 1.8, guard: 0, sheen: 0.4, curl: 0.1, angle: 90, soft: 0.7, depth: 0.3 }, ["#5a3e2b", "#2e1f15", "#7d5a40", "#46301f"], "fur", { sub: "sleek" }),
  a_rex: AF("Rex rabbit", "Rex rabbits have no long guard hairs, so the coat is an even, velvety plush of short hair.",
    { mm: 10, groomed: 0.8, lift: 0.35, lengthVar: 0.1, roughness: 0.78, pelt: 1, clump2: 0.1, stray: 0.0, thick: 0.6, clump: 0.05, puff: 0.14, density: 1.7, guard: 0, sheen: 0.25, curl: 0.3, angle: 90, soft: 0.75, depth: 0.3 }, ["#8a7766", "#4b3f35", "#d8cdbf", "#6f5e50"], "fur", { sub: "sleek" }),
  a_chinchilla: AF("Chinchilla", "The densest fur of any land animal: short, fine and soft with no guard hairs, slate blue-grey with dark tips.",
    { mm: 30, groomed: 0.3, lift: 0.4, lengthVar: 0.2, colourVar: 0.3, roughness: 0.8, pelt: 1, clump2: 0.2, stray: 0.0, clump: 0.1, puff: 0.45, density: 1.6, guard: 0, sheen: 0.25, curl: 0.2, thick: 0.55, tip: 0.6, tipColour: "#3e4044", angle: 90, soft: 0.75, depth: 0.35 }, ["#a9adb2", "#3e4044", "#e7e8ea", "#8a8e94"], "fur", { sub: "sleek" }),
  // Patterned
  a_tiger: AF("Tiger", "Short, sleek and close-lying with a soft sheen: orange with black tiger stripes and a white belly. Shape the stripes with the groom view's Stripe and Ink tools.",
    { mm: 20, combed: 0.3, lengthVar: 0.3, colourVar: 0.3, whorls: 0.05, roughness: 0.65, pelt: 1, clump2: 0.25, stray: 0.01, thick: 0.8, clump: 0.15, puff: 0.3, density: 1.2, guard: 0.6, sheen: 0.4, curl: 0.05, angle: 90, soft: 0.5, depth: 0.4 }, ["#d98a2b", "#1c1712", "#f4ead8", "#b86e1e"], "fur", { sub: "pattern", markings: "tiger", markScale: 3 }),
  a_leopard: AF("Leopard", "Short, dense and sleek: golden coat with black rosettes and tawny centres. Add face spots with the groom view's Ink tool.",
    { mm: 14, combed: 0.3, lengthVar: 0.3, colourVar: 0.3, whorls: 0.05, roughness: 0.65, pelt: 1, clump2: 0.25, stray: 0.01, thick: 0.8, clump: 0.12, puff: 0.25, density: 1.3, guard: 0.6, sheen: 0.4, curl: 0.05, angle: 90, soft: 0.5, depth: 0.4 }, ["#d9ad5c", "#1f1a14", "#f2e7cf", "#a8732f"], "fur", { sub: "pattern", markings: "rosettes", markScale: 3 }),
  a_zebra: AF("Zebra", "Very short, stiff and flat hair with a light sheen, white with black stripes. Shape them with the groom view's Stripe tool.",
    { mm: 9, combed: 0.6, groomed: 0.5, lengthVar: 0.15, spread: 0.15, roughness: 0.6, pelt: 1, clump2: 0.1, stray: 0.0, thick: 0.9, clump: 0.05, puff: 0.12, density: 1.5, guard: 0.3, sheen: 0.35, curl: 0.05, angle: 90, soft: 0.3, depth: 0.25 }, ["#f3f0ea", "#1b1a19", "#ffffff", "#2a2928"], "fur", { sub: "pattern", markings: "stripes", markScale: 4 }),
  // Cats: one coat (short, soft and fine, guard hairs about 25 mm, a few guard hairs over a soft
  // underfur), in the common colours and patterns. Tabby is the wild pattern; the others are
  // solid (black, blue-grey, white), silver (smoke, shaded: pale roots, dark ends), or the two
  // pigments mixed (tortoiseshell) or patched on white (calico).
  a_cat: CAT("Cat – brown tabby", "Mackerel tabby: narrow dark stripes down the sides over a warm grey-brown coat.", {}, ["#9a8a76", "#3a3128", "#e6ddd0", "#6e604f"], "tiger", 4),
  a_cat_ginger: CAT("Cat – ginger tabby", "Red (ginger) mackerel tabby: darker orange stripes on an orange coat, cream underneath.", {}, ["#d08a4e", "#9c5222", "#f1d7b4", "#b06b35"], "tiger", 4),
  a_cat_classic: CAT("Cat – classic tabby", "Classic (blotched) tabby: broad dark swirls rather than stripes.", {}, ["#9a8a76", "#2f2821", "#e6ddd0", "#6e604f"], "classic", 4),
  a_cat_spotted: CAT("Cat – spotted tabby", "Spotted tabby: the stripes broken into rows of dark spots.", {}, ["#a8957b", "#3a3128", "#ebe2d4", "#7a6a56"], "spots", 5),
  a_cat_ticked: CAT("Cat – ticked", "Ticked (agouti), like an Abyssinian: no stripes, each hair banded with dark tips over a warm coat.", { guard: 0.8, tip: 0.6, tipColour: "#3a2a1e" }, ["#b07a4c", "#4a3424", "#e8c9a2", "#8d5e38"], "none", 3),
  a_cat_black: CAT("Cat – black", "Solid black, glossy.", { roughness: 0.55, sheen: 0.45 }, ["#1d1a19", "#0e0c0c", "#2c2826", "#151312"], "none", 3),
  a_cat_blue: CAT("Cat – blue-grey", "Solid blue (dilute black), like a British Shorthair or Russian Blue.", {}, ["#7e858d", "#5d636a", "#a3a9b0", "#6c7279"], "none", 3),
  a_cat_white: CAT("Cat – white", "Solid white.", { colourVar: 0.15 }, ["#f1eee8", "#d9d3c9", "#ffffff", "#e5e0d8"], "none", 3),
  a_cat_smoke: CAT("Cat – black smoke", "Black smoke: looks solid black, with white roots that show where the coat parts.", { guard: 0.9, tip: 0.95, tipColour: "#141312" }, ["#57524f", "#1c1a19", "#8a8581", "#3f3b39"], "none", 3),
  a_cat_silver: CAT("Cat – silver shaded", "Silver shaded: a white coat with black-tipped hairs, darker along the back.", { guard: 0.9, tip: 0.8, tipColour: "#222224" }, ["#bdbcba", "#4a4a4d", "#efeeec", "#a3a2a0"], "none", 3),
  a_cat_tortie: CAT("Cat – tortoiseshell", "Tortoiseshell: black and orange mixed in fine, uneven mottles.", {}, ["#211a16", "#211a16", "#c77434", "#4a3222"], "tortie", 4),
  a_cat_calico: CAT("Cat – calico", "Calico: separate black and orange patches on white.", {}, ["#f2eee7", "#211a16", "#d0803e", "#e0d9cf"], "calico", 3),
  a_cowhide: AF("Cowhide", "Hair-on cowhide: very short, flat, smooth hair with a soft shine, white with black patches.",
    { mm: 7, combed: 0.8, groomed: 0.6, lengthVar: 0.15, spread: 0.15, whorls: 0.08, roughness: 0.6, pelt: 1, clump2: 0.1, stray: 0.0, thick: 0.8, clump: 0.05, puff: 0.07, density: 1.7, guard: 0.2, sheen: 0.35, curl: 0.05, angle: 90, soft: 0.3, depth: 0.2 }, ["#f2efe8", "#1d1b19", "#7a4a2a", "#3b2a1f"], "fur", { sub: "pattern", markings: "patches", markScale: 3 }),
  // Long and lofty
  a_redfox: AF("Red fox", "Long, lofty and soft, with long guard hairs: russet coat, dark legs and a white chest (paint them with Ink and Pale in the groom view).",
    { mm: 55, lengthVar: 0.5, spread: 0.35, colourVar: 0.35, whorls: 0.08, roughness: 0.72, pelt: 1, clump2: 0.5, stray: 0.04, thick: 0.8, clump: 0.4, puff: 0.85, density: 1.1, guard: 0.75, sheen: 0.35, curl: 0.15, tip: 0.15, tipColour: "#efe2cf", angle: 90, soft: 0.7, depth: 0.6 }, ["#b5562a", "#2a1c16", "#efe3d1", "#8a3f1e"], "fur", { sub: "long" }),
  a_arcticfox: AF("Arctic fox", "Very long, very dense winter coat, soft and matte, nearly all underfur: pure white.",
    { mm: 60, lengthVar: 0.45, lift: 0.35, spread: 0.4, colourVar: 0.15, roughness: 0.85, pelt: 1, clump2: 0.45, stray: 0.04, thick: 0.7, clump: 0.35, puff: 0.9, density: 1.7, guard: 0.35, sheen: 0.2, curl: 0.3, angle: 90, soft: 0.85, depth: 0.55 }, ["#f1efe9", "#d6d1c6", "#ffffff", "#e4e0d8"], "fur", { sub: "long" }),
  a_coyote: AF("Coyote", "Long, full and lofty, with black-tipped guard hairs over a tawny coat and a pale belly.",
    { mm: 60, lengthVar: 0.55, spread: 0.4, colourVar: 0.4, greys: 0.05, whorls: 0.1, roughness: 0.75, pelt: 1, clump2: 0.5, stray: 0.04, thick: 0.9, clump: 0.4, puff: 0.85, density: 1.0, guard: 0.85, sheen: 0.3, curl: 0.15, tip: 0.55, tipColour: "#2b2622", angle: 90, soft: 0.65, depth: 0.65 }, ["#a8906f", "#2b2622", "#e4d7c2", "#7d6a52"], "fur", { sub: "long" }),
  a_wolf: AF("Grey wolf", "A thick double coat: long, coarse, dark-tipped guard hairs over a dense pale underfur.",
    { mm: 70, lengthVar: 0.55, lift: 0.2, spread: 0.4, colourVar: 0.45, greys: 0.1, whorls: 0.1, roughness: 0.78, pelt: 1, clump2: 0.55, stray: 0.05, thick: 1, clump: 0.45, puff: 0.95, density: 1.1, guard: 0.85, sheen: 0.3, curl: 0.2, tip: 0.5, tipColour: "#2a2826", angle: 90, soft: 0.6, depth: 0.75 }, ["#8f8a82", "#2a2826", "#d9d4cb", "#6a645c"], "fur", { sub: "long" }),
  a_raccoon: AF("Raccoon", "Long, coarse, thick guard hairs banded light and dark over a woolly underfur: a grizzled silver-brown.",
    { mm: 36, lengthVar: 0.5, lift: 0.25, spread: 0.45, colourVar: 0.45, greys: 0.08, roughness: 0.8, pelt: 1, clump2: 0.55, stray: 0.05, clump: 0.45, puff: 0.8, density: 1.0, guard: 0.9, sheen: 0.3, curl: 0.2, thick: 1.1, tip: 0.5, tipColour: "#d9d2c5", angle: 90, soft: 0.55, depth: 0.7 }, ["#6f675d", "#1e1c1a", "#b9b1a4", "#4a443d"], "fur", { sub: "long" }),
  // Brown bear: coarse guard hairs 6 to 10 cm, a little wavy, gathered in loose locks over a dense
  // woolly underfur; most guard hairs dark brown with a pale blond tip band (grizzled).
  a_bear: AF("Brown bear", "Long, coarse guard hairs in loose locks over a woolly underfur, dark brown with grizzled pale tips.",
    { mm: 80, lengthVar: 0.6, lift: 0.2, spread: 0.45, colourVar: 0.4, whorls: 0.12, patchy: 0.05, roughness: 0.82, pelt: 1, clump2: 0.6, stray: 0.05, puff: 1, density: 1, guard: 0.8, clump: 0.55, sheen: 0.2, curl: 0.25, thick: 1.3, tip: 0.6, tipColour: "#b8925f", angle: 90, soft: 0.5, depth: 0.8 }, ["#5e3d26", "#24160d", "#7a5636", "#45301e"], "fur", { sub: "long" }),
  a_dog: AF("Long-haired dog", "Long, silky, wavy coat with feathering, like a golden retriever or a setter.",
    { mm: 34, groomed: 0.35, lengthVar: 0.45, curlSize: 1.8, spread: 0.3, colourVar: 0.3, roughness: 0.6, pelt: 1, clump2: 0.65, stray: 0.03, thick: 0.7, clump: 0.55, puff: 0.75, density: 1.0, guard: 0.6, sheen: 0.45, curl: 0.25, angle: 90, soft: 0.6, depth: 0.6 }, ["#c99456", "#7a5227", "#ecd2a6", "#a8743c"], "fur", { sub: "long" }),
  a_highland: AF("Highland cattle", "Very long, coarse, wavy hair in thick strands, ginger-red.",
    { mm: 44, lengthVar: 0.6, curlSize: 1.6, spread: 0.5, colourVar: 0.4, whorls: 0.15, patchy: 0.05, roughness: 0.85, pelt: 1, clump2: 0.7, stray: 0.06, clump: 0.7, puff: 1, density: 0.85, guard: 0.85, sheen: 0.25, curl: 0.6, thick: 1.3, angle: 90, soft: 0.5, depth: 0.8 }, ["#b0642e", "#5e2f12", "#d48f55", "#8a4a20"], "fur", { sub: "long" }),
  // Wool and curls
  a_angora: AF("Angora rabbit", "Long, fine, cloud-like wool with no guard hairs, light and fluffy and every which way.",
    { mm: 40, lift: 0.6, spread: 0.8, lengthVar: 0.5, whorls: 0.15, opacity: 0.85, roughness: 0.85, pelt: 1, clump2: 0.3, stray: 0.06, clump: 0.3, puff: 0.9, density: 1.3, guard: 0, sheen: 0.15, curl: 0.35, thick: 0.45, tipWidth: 0.2, angle: 90, soft: 0.8, depth: 0.5 }, ["#f3efe8", "#cfc8bd", "#ffffff", "#e2dcd2"], "fur", { sub: "wool" }),
  a_persian: AF("Persian lamb", "Karakul (astrakhan): tight, flat, glossy curls very close to the skin, black or grey.",
    { mm: 23, curlSize: 0.5, clump: 0.6, groomed: 0.2, lengthVar: 0.2, colourVar: 0.2, roughness: 0.5, type: "curly", puff: 0.2, density: 1.4, curl: 1, tipWidth: 0.85, sheen: 0.55, thick: 1.3, angle: 90, soft: 0.4 }, ["#2e2c2a", "#121110", "#4a4744", "#3a3836"], "curly", { sub: "wool" }),
  a_mongolian: AF("Mongolian lamb", "Long, silky, wavy locks with wispy ends, light and loose.",
    { mm: 54, curlSize: 1.6, lengthVar: 0.5, spread: 0.5, clump2: 0.35, stray: 0.05, roughness: 0.75, type: "curly", puff: 1, density: 1.0, curl: 0.55, tipWidth: 0.2, sheen: 0.3, tip: 0.2, tipColour: "#ffffff", angle: 90, soft: 0.75 }, ["#efe9df", "#cfc5b6", "#ffffff", "#e0d7c8"], "curly", { sub: "wool" }),
  a_shearling: AF("Shearling", "Sheepskin with the wool sheared short and even: a dense, soft, crimped pile.",
    { mm: 27, groomed: 0.8, lengthVar: 0.12, curlSize: 0.8, clump: 0.4, roughness: 0.85, type: "curly", puff: 0.3, density: 1.4, curl: 0.75, tipWidth: 0.45, sheen: 0.1, angle: 90, soft: 0.7 }, ["#e8dcc6", "#b9a888", "#f5eee2", "#d6c6aa"], "curly", { sub: "wool" }),
  a_mohair: AF("Mohair", "Angora goat: long, lustrous ringlets that catch the light.",
    { mm: 120, curlSize: 1.3, lengthVar: 0.4, clump: 0.6, roughness: 0.4, type: "curly", puff: 0.75, density: 1.0, curl: 0.5, tipWidth: 0.6, sheen: 0.65, thick: 0.9, angle: 90, soft: 0.55 }, ["#efe8dc", "#c9bda9", "#ffffff", "#dcd2c0"], "curly", { sub: "wool" }),
  a_alpaca: AF("Suri alpaca", "Long, silky, hanging pencil locks with little crimp and a high lustre.",
    { mm: 110, combed: 0.4, clump: 0.65, lengthVar: 0.35, roughness: 0.5, type: "curly", puff: 1, density: 1.0, curl: 0.12, tipWidth: 0.55, sheen: 0.55, angle: 90, soft: 0.6 }, ["#cdb89a", "#8a7255", "#ebdfcb", "#b39c7b"], "curly", { sub: "wool" }),
};
Object.assign(MATERIAL_PRESETS, ANIMAL_PRESETS);

// Colour sets. Each layer draws with one set: its own Ink, Fill A and Fill B, each with its own
// colour (palette entries 1 + 3*set ...) and its own material zone. Set 1 is the original three.
export const MAX_SETS = 3;
export const ZONE_KEYS = ["ink", "f1", "f2", "ink2", "f3", "f4", "ink3", "f5", "f6"];
export const ZONE_LABELS = ["Ink", "Fill A", "Fill B", "Ink 2", "Fill A 2", "Fill B 2", "Ink 3", "Fill A 3", "Fill B 3"];
// A zone the material does not define yet behaves like the same zone of set 1.
export const zoneOf = (mat, k) => mat[ZONE_KEYS[k]] ?? mat[ZONE_KEYS[k % 3]];

export function presetMaterial(key) {
  const p = MATERIAL_PRESETS[key];
  return { preset: key, scale: 1, tileCm: 30, ...JSON.parse(JSON.stringify({ ground: p.ground, ink: p.ink, f1: p.f1, f2: p.f2 })) };
}

export function materialOf(project) {
  return project.material?.ground ? project.material : presetMaterial("flat");
}

// Repeats per tile for each structure, before the size controls are applied.
const BASE = { satin: 220, wool: 105, tatami: 150, couched: 200, linen: 160, twill: 220, tweed: 96, cross: 84, knit: 56, tulle: 120, bars: 30, lacecloth: 170,
  pile: 110, mosaic: 74, leather: 170, wood: 9, soumak: 120, hooked: 56, jute: 36, loop: 100, moss: 16 };
// Stitch counts per tile. Base counts are for a 30 cm tile; a larger tile keeps the same stitch
// size in the real world, so it gets proportionally more stitches across. Stitch size scales them.
export const BASE_TILE_CM = 30;
export function counts(mat) {
  const s = (mat.scale ?? 1) * (BASE_TILE_CM / Math.max(1, mat.tileCm ?? BASE_TILE_CM));
  const c = (base, d = 1) => Math.max(2, Math.round((base * d) / s));
  const knit = c(BASE.knit);
  // Knitted stitches are wider than they are tall: about 4 rows for every 3 stitches.
  return { c, cross: c(BASE.cross), linen: c(BASE.linen, mat.ground.density), satin: c(BASE.satin), knit,
    knitRows: Math.round(knit * 1.33) };
}

// ---- Helpers ---------------------------------------------------------------------

import { clamp01, hexRGB } from "./util.js";
const frac = (v) => v - Math.floor(v);

function boxBlur(src, n, r) {
  r = Math.min(r, (n >> 1) - 1);
  const dst = new Float32Array(src.length), inv = 1 / (2 * r + 1);
  for (let y = 0; y < n; y++) {
    const row = y * n;
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += src[row + ((i + n) % n)];
    for (let x = 0; x < n; x++) {
      dst[row + x] = sum * inv;
      const a = x + r + 1, b = x - r;
      sum += src[row + (a < n ? a : a - n)] - src[row + (b >= 0 ? b : b + n)];
    }
  }
  // Vertical pass, walked row by row so memory is read in order.
  const out = new Float32Array(src.length), col = new Float32Array(n);
  for (let i = -r; i <= r; i++) { const row = ((i + n) % n) * n; for (let x = 0; x < n; x++) col[x] += dst[row + x]; }
  for (let y = 0; y < n; y++) {
    const row = y * n, a = y + r + 1, b = y - r;
    const add = (a < n ? a : a - n) * n, sub = (b >= 0 ? b : b + n) * n;
    for (let x = 0; x < n; x++) {
      out[row + x] = col[x] * inv;
      col[x] += dst[add + x] - dst[sub + x];
    }
  }
  return out;
}

// Gaussian approximated by three box passes. sigma is a fraction of the tile.
function blur(src, n, sigmaTile) {
  const s = sigmaTile * n;
  const r = Math.max(1, Math.round((-1 + Math.sqrt(1 + 4 * s * s)) / 2));
  return boxBlur(boxBlur(boxBlur(src, n, r), n, r), n, r);
}

// Angle of the wrapped gradient of a blurred field (image coordinates, y down).
function gradAngle(fields, n) {
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const up = ((y - 1 + n) % n) * n, dn = ((y + 1) % n) * n, row = y * n;
    for (let x = 0; x < n; x++) {
      const l = (x - 1 + n) % n, r = (x + 1) % n;
      let gx = 0, gy = 0;
      for (const f of fields) { gx += f[row + r] - f[row + l]; gy += f[dn + x] - f[up + x]; }
      out[row + x] = Math.atan2(gy, gx);
    }
  }
  return out;
}

function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

// Periodic value noise with a whole number of lattice cells per tile.
function valueNoise(n, cells, seed, out, amp) {
  const lat = new Float32Array(cells * cells);
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) lat[j * cells + i] = hash(i, j, seed);
  for (let y = 0; y < n; y++) {
    const fy = ((y + 0.5) / n) * cells, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
    const r0 = (iy % cells) * cells, r1 = ((iy + 1) % cells) * cells;
    for (let x = 0; x < n; x++) {
      const fx = ((x + 0.5) / n) * cells, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
      const c0 = ix % cells, c1 = (ix + 1) % cells;
      const a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx;
      const b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
      out[y * n + x] += amp * (a + (b - a) * sy);
    }
  }
}

// The worker lives between bakes, so fields that depend only on settings are kept for the next
// one. Only preview-sized maps are kept, to bound memory; results are treated as read-only.
function lru(max, bigMax = 0) {
  const map = new Map(), big = new Map();
  return (key, n, make) => {
    if (n > 1024) {
      // Full-size fields are kept too where there is room for them (the Painter baker, which
      // re-bakes the same size over and over): a few, as each 4096 field is 64 MB.
      if (!bigMax || n > 4096) return make();
      if (big.has(key)) { const v = big.get(key); big.delete(key); big.set(key, v); return v; }
      const v = make();
      big.set(key, v);
      if (big.size > bigMax) big.delete(big.keys().next().value);
      return v;
    }
    if (map.has(key)) { const v = map.get(key); map.delete(key); map.set(key, v); return v; }
    const v = make();
    map.set(key, v);
    if (map.size > max) map.delete(map.keys().next().value);
    return v;
  };
}
const noiseCache = lru(32, typeof process !== "undefined" && process.versions?.node ? 6 : 0), groundCache = lru(4), tableCache = new Map();

export function fbm(n, cells, octaves, seed) {
  return noiseCache(`${n}:${cells}:${octaves}:${seed}`, n, () => fbmRaw(n, cells, octaves, seed));
}

function fbmRaw(n, cells, octaves, seed) {
  const out = new Float32Array(n * n);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    valueNoise(n, cells << o, seed + o * 17, out, amp);
    total += amp;
    amp *= 0.5;
  }
  let m = 0, v = 0;
  for (let i = 0; i < out.length; i++) m += out[i];
  m /= out.length;
  for (let i = 0; i < out.length; i++) v += (out[i] - m) ** 2;
  const sd = Math.sqrt(v / out.length) || 1;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - m) / sd;
  return out;
}

// How much sub-thread detail (ply twist) a map can show: none when one period would be under
// about 3 pixels, full from about 6.
const plyAmp = (n, perTile) => clamp01((n / perTile - 3) / 3);

const ridge = (p) => Math.abs(Math.sin(Math.PI * p)) ** 0.55;
const bar = (p) => clamp01(1 - Math.abs(p - Math.round(p)) / 0.09);

function smoothAngle(theta, n, sigma, weight) {
  const c = new Float32Array(theta.length), s2 = new Float32Array(theta.length);
  for (let i = 0; i < theta.length; i++) { const w = 0.05 + weight[i]; c[i] = w * Math.cos(2 * theta[i]); s2[i] = w * Math.sin(2 * theta[i]); }
  const bc = blur(c, n, sigma), bs = blur(s2, n, sigma), out = new Float32Array(theta.length);
  for (let i = 0; i < theta.length; i++) out[i] = 0.5 * Math.atan2(bs[i], bc[i]);
  return out;
}

// How strongly a stroke pulls at distance d from its line: full across the core, then a smooth
// fade to nothing at the brush edge. soft (0..1) is the share of the radius that fades.
function strokeFalloff(d, rp, soft) {
  const x = d / rp, core = 1 - Math.max(0.05, Math.min(1, soft));
  if (x <= core) return 1;
  const t = Math.min(1, (x - core) / (1 - core));
  return 1 - t * t * (3 - 2 * t);
}

// Painted stitch direction. Strokes are polylines in tile units (they may run past the tile
// edge; pixels wrap). Each segment sets the thread direction within its brush radius.
function brushField(strokes, n) {
  const N = n * n, c2 = new Float32Array(N), s2 = new Float32Array(N), w = new Float32Array(N);
  for (const st of strokes) {
    const pts = st.p, r = Math.max(0.004, st.r ?? 0.04), rp = r * n, soft = st.soft ?? 0.6;
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const ax = pts[k] * n, ay = pts[k + 1] * n, bx = pts[k + 2] * n, by = pts[k + 3] * n;
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      if (L2 < 1e-6) continue;
      const ang = Math.atan2(dy, dx), cc = Math.cos(2 * ang), ss = Math.sin(2 * ang);
      const x0 = Math.floor(Math.min(ax, bx) - rp), x1 = Math.ceil(Math.max(ax, bx) + rp);
      const y0 = Math.floor(Math.min(ay, by) - rp), y1 = Math.ceil(Math.max(ay, by) + rp);
      for (let y = y0; y <= y1; y++) {
        const row = (((y % n) + n) % n) * n;
        for (let x = x0; x <= x1; x++) {
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
          const d = Math.sqrt((x - ax - t * dx) * (x - ax - t * dx) + (y - ay - t * dy) * (y - ay - t * dy));
          if (d >= rp) continue;
          // Overlapping strokes blend by weight instead of the nearest one winning outright.
          const f = strokeFalloff(d, rp, soft), i = row + (((x % n) + n) % n);
          c2[i] += f * cc; s2[i] += f * ss; if (f > w[i]) w[i] = f;
        }
      }
    }
  }
  return { c2, s2, w };
}

function steer(theta, b, offset) {
  const out = new Float32Array(theta.length);
  for (let i = 0; i < theta.length; i++) {
    const w = b.w[i];
    if (w <= 0) { out[i] = theta[i]; continue; }
    const t = Math.atan2(b.s2[i], b.c2[i]) / 2 + offset;
    const c = (1 - w) * Math.cos(2 * theta[i]) + w * Math.cos(2 * t), s2 = (1 - w) * Math.sin(2 * theta[i]) + w * Math.sin(2 * t);
    out[i] = 0.5 * Math.atan2(s2, c);
  }
  return out;
}

// Stripes that follow a direction field. Eight whole-number stripe vectors are blended
// by how well each matches the local direction, which keeps the result periodic.
const CANDIDATES = [[1, 0], [5, 1], [5, 2], [3, 2], [1, 1], [2, 3], [2, 5], [1, 5],
  [0, 1], [-1, 5], [-2, 5], [-2, 3], [-1, 1], [-3, 2], [-5, 2], [-5, 1]];
const BINS = 2048;
function stripeTable(K) {
  if (!tableCache.has(K)) tableCache.set(K, buildStripeTable(K));
  return tableCache.get(K);
}

function buildStripeTable(K) {
  const cands = CANDIDATES.map(([a, b]) => {
    const k = Math.max(1, Math.round(K / Math.sqrt(a * a + b * b)));
    return { kx: k * a, ky: k * b, phi: Math.atan2(b, a) };
  });
  // For each direction bin: the candidates that take part, with normalised weights.
  const table = [];
  for (let j = 0; j < BINS; j++) {
    const psi = ((j + 0.5) / BINS) * Math.PI;
    let list = [], ws = 0;
    for (const q of cands) {
      const c = Math.cos(2 * (psi - q.phi));
      if (c <= 0.93) continue;
      const w = c ** 160;
      list.push([q.kx, q.ky, w]);
      ws += w;
    }
    list = list.filter((e) => e[2] / ws > 1e-3).map(([kx, ky, w]) => [kx, ky, w / ws]);
    table.push(list);
  }
  return table;
}

function orientedStripes(theta, n, offset, K, profile, weightOf) {
  const table = stripeTable(K);
  const out = new Float32Array(n * n), PI = Math.PI;
  for (let y = 0; y < n; y++) {
    const v = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (weightOf && weightOf[i] < 0.002) continue;
      const u = (x + 0.5) / n;
      let a = (theta[i] + offset) % PI;
      if (a < 0) a += PI;
      const list = table[Math.min(BINS - 1, (a / PI) * BINS | 0)];
      let acc = 0;
      for (let e = 0; e < list.length; e++) { const q = list[e]; acc += q[2] * profile(q[0] * u + q[1] * v); }
      out[i] = acc;
    }
  }
  return out;
}

// ---- Ground cloth ----------------------------------------------------------------

function weave(U, V, twill) {
  const fu = frac(U), fv = frac(V);
  const iu = Math.floor(U), iv = Math.floor(V);
  const over = twill ? ((((iu + iv) % 4) + 4) % 4) < 2 : ((iu + iv) & 1) === 0;
  const warp = Math.sin(Math.PI * fu) ** 0.7 * (0.55 + 0.45 * Math.sin(Math.PI * fv));
  const weft = Math.sin(Math.PI * fv) ** 0.7 * (0.55 + 0.45 * Math.sin(Math.PI * fu));
  return over ? [warp, 1] : [weft, 0]; // 1: thread runs vertically
}

// Jittered square lattice with C cells across: nearest and second-nearest seed distance
// (in cell units), and the nearest seed's wrapped index and position. Periodic in both axes.
function voronoi(u, v, C, jitter, seed) {
  const gx = u * C, gy = v * C, ix = Math.floor(gx), iy = Math.floor(gy);
  let d1 = 1e9, d2 = 1e9, bi = 0, bj = 0, bx = 0, by = 0;
  for (let j = iy - 1; j <= iy + 1; j++) for (let i = ix - 1; i <= ix + 1; i++) {
    const wi = ((i % C) + C) % C, wj = ((j % C) + C) % C;
    const px = i + 0.5 + jitter * hash(wi, wj, seed), py = j + 0.5 + jitter * hash(wi, wj, seed + 1);
    const d = Math.sqrt((gx - px) * (gx - px) + (gy - py) * (gy - py));
    if (d < d1) { d2 = d1; d1 = d; bi = wi; bj = wj; bx = px; by = py; } else if (d < d2) d2 = d;
  }
  return [d1, d2, bi, bj, bx / C, by / C];
}

// One stockinette stitch in cell coordinates: two twisted yarn legs that meet in a V at the
// bottom. Returns the yarn height (0 in the gaps) and the leg direction.
function knitStitch(cu, cv) {
  let best = 0, ang = Math.PI / 2;
  for (const s of [-1, 1]) {
    const x0 = 0.5 + s * 0.4, y0 = -0.14, dx = -s * 0.37, dy = 1.28;
    const t = clamp01(((cu - x0) * dx + (cv - y0) * dy) / (dx * dx + dy * dy));
    const d = Math.sqrt((cu - x0 - t * dx) * (cu - x0 - t * dx) + (cv - y0 - t * dy) * (cv - y0 - t * dy));
    const r = Math.sqrt(clamp01(1 - (d / 0.21) ** 2));
    const ply = 0.8 + 0.2 * Math.sin(2 * Math.PI * (t * 4.5 + s * d * 9));
    if (r * ply > best) { best = r * ply; ang = Math.atan2(dy, dx); }
  }
  return [best, ang];
}

// Honeycomb net: the threads are the edges of the Voronoi cells of a triangular lattice.
// Cx columns and an even number of rows Cy keep it periodic. Returns [thread height, angle].
function honeycomb(u, v, Cx, Cy, w, jitter = 0) {
  const gx = u * Cx, gy = v * Cy, j0 = Math.floor(gy);
  let d1 = 1e9, d2 = 1e9, p1x = 0, p1y = 0, p2x = 0, p2y = 0;
  for (let j = j0 - 1; j <= j0 + 1; j++) {
    const o = (((j % 2) + 2) % 2) * 0.5, i0 = Math.floor(gx - o);
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      // Jitter is keyed to the wrapped lattice index, so the irregular net still tiles.
      const wi = ((i % Cx) + Cx) % Cx, wj = ((j % Cy) + Cy) % Cy;
      const px = (i + o + 0.5 + jitter * hash(wi, wj, 5)) / Cx, py = (j + 0.5 + jitter * hash(wi, wj, 9)) / Cy;
      const d = Math.sqrt((u - px) * (u - px) + (v - py) * (v - py));
      if (d < d1) { d2 = d1; p2x = p1x; p2y = p1y; d1 = d; p1x = px; p1y = py; }
      else if (d < d2) { d2 = d; p2x = px; p2y = py; }
    }
  }
  const e = (d2 - d1) * Cx;
  return [Math.sqrt(clamp01(1 - (e / w) ** 2)), Math.atan2(p2y - p1y, p2x - p1x) + Math.PI / 2];
}

// Grout colour for mosaic and tile. Fixed, so an engine can recolour around it (see ColorMask alpha).
export const GROUT = [0.64, 0.62, 0.58];

// Grounds whose cells (tufts, tesserae) take one colour each, from the pattern at the cell centre.
const CELLULAR = new Set(["pile", "mosaic", "fur", "shag", "curly", "soumak", "hooked", "jute", "loop", "hilo", "moss"]);
// Rug constructions drawn by rugGround.
const RUG_GROUNDS = new Set(["soumak", "hooked", "jute", "loop", "hilo", "moss"]);
// Strand grounds. On these a Printed zone dyes the strands instead of lying flat on top.
export const HAIRY = new Set(["fur", "shag", "curly"]); // grounds drawn as hair

// Comb strokes for fur: like brushField, but keeps which way along the stroke the hair points
// (fur lies one way; a thread has no head or tail).
function combField(strokes, n) {
  const N = n * n, cx = new Float32Array(N), cy = new Float32Array(N), w = new Float32Array(N);
  for (const st of strokes) {
    const pts = st.p, r = Math.max(0.004, st.r ?? 0.04), rp = r * n, soft = st.soft ?? 0.6;
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const ax = pts[k] * n, ay = pts[k + 1] * n, bx = pts[k + 2] * n, by = pts[k + 3] * n;
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      if (L2 < 1e-6) continue;
      const L = Math.sqrt(L2), ux = dx / L, uy = dy / L;
      const x0 = Math.floor(Math.min(ax, bx) - rp), x1 = Math.ceil(Math.max(ax, bx) + rp);
      const y0 = Math.floor(Math.min(ay, by) - rp), y1 = Math.ceil(Math.max(ay, by) + rp);
      for (let y = y0; y <= y1; y++) {
        const row = (((y % n) + n) % n) * n;
        for (let x = x0; x <= x1; x++) {
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
          const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
          if (d >= rp) continue;
          const f = strokeFalloff(d, rp, soft), i = row + (((x % n) + n) % n);
          cx[i] += f * ux; cy[i] += f * uy; if (f > w[i]) w[i] = f;
        }
      }
    }
  }
  for (let i = 0; i < N; i++) {
    const L = Math.hypot(cx[i], cy[i]);
    if (L > 1e-6) { cx[i] /= L; cy[i] /= L; } else w[i] = 0;
  }
  return { cx, cy, w };
}

// A groom painted on a model (the Fur groom view): per point of the model's UV layout, the way
// the hair lies (dx, dy, how much of it is combed, w), its length (0..2, 1 as made), density,
// clump and lift (fluffed up), and cover (1 where the layout holds part of the model). T is how
// many tiles of fur span the layout, so hairs keep the size they have on a tile.
function groomAngles(GR, comb) {
  const N = GR.S * GR.S, out = new Float32Array(N), cx = Math.cos(comb), cy = Math.sin(comb);
  for (let i = 0; i < N; i++) {
    const w = GR.w[i];
    out[i] = Math.atan2((1 - w) * cy + w * GR.dy[i], (1 - w) * cx + w * GR.dx[i]);
  }
  return out;
}
const groomIndex = (GR) => (u, v) => Math.min(GR.S - 1, Math.max(0, Math.floor(u * GR.S))) + Math.min(GR.S - 1, Math.max(0, Math.floor(v * GR.S))) * GR.S;

const hexLin = (h) => (h && /^#[0-9a-f]{6}$/i.test(h) ? hexRGB(h) : [0.95, 0.93, 0.89]);

// Fur and shag: strands drawn one by one into a height buffer, so a strand on top hides the
// ones below. Sizes are fractions of the tile and the strands are the same at every map size,
// so the preview and the export match. Each strand takes the colour of the zone under its root.
//
// Fur has two coats: a dense, soft underfur and sparse, longer, glossier guard hairs over it.
// Tip colour frosts the hair ends. Comb strokes (the direction brush) steer the way it lies, and
// Matting (wear) presses patches flat and clumps them. F holds the per-pixel outputs.
// Where a hair grows from, as a cell of a 1024 grid over the map: painted fur colours are looked up there.
const ROOT_Q = 1024;
const rootKey = (u, v) => Math.min(ROOT_Q - 1, Math.max(0, Math.floor(u * ROOT_Q))) + Math.min(ROOT_Q - 1, Math.max(0, Math.floor(v * ROOT_Q))) * ROOT_Q;

function strands(mat, n, s, labelAt, zones, F, keep) {
  const g = mat.ground, shag = g.type === "shag", N = n * n;
  const puff = g.puff ?? 0.6, curl = g.curl ?? (shag ? 0.75 : 0.3), dens = g.density ?? 1;
  const guard = g.guard ?? (shag ? 0 : 0.4), tipAmt = g.tip ?? 0;
  const comb = ((g.angle ?? 90) * Math.PI) / 180;
  // Small clumps (gather inside a lock, past 0.5) and Depth (the coat's layering: darker gaps above
  // 0.5, flatter below), as made at 0.5.
  const clump2G = Math.max(0, (g.clump2 ?? 0.5) - 0.5) * 2, depthG = (g.depth ?? 0.5) - 0.5;
  // The settings the animal coats have, here too (each as made at its default): Clumps (how far a
  // lock's hairs draw together), Flyaways, and the Motif Loom Hair panel's.
  const groomK = g.groomed ?? 0, combK = g.combed ?? 0;
  const clumpG = g.clump ?? 0.5, flyK = Math.max(0, (g.stray ?? 0.03) - 0.03) * 1.2 * (1 - groomK);
  const lenVar = (g.lengthVar ?? 0.35) * (1 - 0.75 * groomK), curlSize = Math.max(0.2, g.curlSize ?? 1), liftG = (g.lift ?? 0) * (1 - combK);
  const spreadK = ((g.spread ?? 0.3) / 0.3) * (1 - 0.6 * groomK) * (1 - 0.4 * combK), whorls = (g.whorls ?? 0) * (1 - 0.7 * groomK);
  const patchy = g.patchy ?? 0, opac = g.opacity ?? 1, cvar = (g.colourVar ?? 0.25) / 0.25, greys = g.greys ?? 0;
  const skinDark = 1.5 - (g.skinShadow ?? 0.5);
  const sst = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const GR = mat.groom || null, TT = GR ? GR.T : 1, gA = GR ? groomAngles(GR, comb) : null, gi = GR ? groomIndex(GR) : null;
  const combAt = GR ? (u, v) => gA[gi(u, v)] : () => comb;
  const Lt = (shag ? 0.035 + 0.11 * puff : 0.012 + 0.09 * puff) * s;     // strand length
  // Root thickness scales the strand; tip thickness is the tip's width as a share of the root.
  const thick = g.thick ?? 1, tipW = Math.max(0.05, Math.min(1, g.tipWidth ?? (shag ? 1 : 0.4)));
  const Rt = ((shag ? 0.0055 : 0.0008) * s * thick) / Math.sqrt(dens);   // strand radius at the root
  // An uneven UV layout and a groom painted thicker than made: see the pelt's hairs.
  const dMore = densMore(GR), uvMore = (GR && GR.uvs ? GR.uvMore : 1) * dMore;
  const under = Math.min(250000 * Math.min(16, TT * TT) * uvMore, Math.round(((shag ? 2.2 : 2.6) * dens) / (Lt * 2 * Rt) * uvMore));
  const guards = Math.round(under * 0.06 * guard);
  // locks across the tile: bigger the more the hair is clumped (as made at Clumps 0.5)
  const lockK = Math.max(0.5, 1 + 2 * (clumpG - 0.5)), partK = Math.max(0, clumpG - 0.5) * 1.1;
  const LC = Math.max(4, Math.min(160 * TT, Math.round(dens / (0.45 * Lt * lockK)))), LC2 = Math.round(LC * 2.6);
  const shagLock = shag ? Math.max(0, clumpG - 0.5) * 2 : 0;          // shag gathers into locks only past 0.5
  const flow = fbm(n, Math.round(3 * TT), 2, 401);
  const whorl = whorls > 0 ? fbm(n, Math.max(2, Math.round(3 * TT)), 2, 405) : null;
  const patches = patchy > 0 ? fbm(n, Math.max(3, Math.round(6 * TT)), 3, 409) : null;
  const wear = mat.wear || {}, matted = wear.matted ?? 0, wseed = ((wear.seed ?? 1) | 0) * 101;
  const mats = matted > 0 ? fbm(n, Math.round(5 * TT), 3, wseed + 7) : null, matFlow = matted > 0 ? fbm(n, Math.round(2 * TT), 2, wseed + 8) : null;
  const brush = !GR && mat.strokes?.length ? combField(mat.strokes, n) : null;
  const at = (u, v) => Math.min(n - 1, Math.floor(((u % 1) + 1) % 1 * n)) + Math.min(n - 1, Math.floor(((v % 1) + 1) % 1 * n)) * n;
  const { h, shade, c2, s2, lab, tip, gloss, loft, fx, fy, sid, root, grey } = F;
  const Z = new Float32Array(N);
  // Undercoat: what shows between the strands, dark and low.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    lab[i] = labelAt((x + 0.5) / n, (y + 0.5) / n);
    if (root) root[i] = rootKey((x + 0.5) / n, (y + 0.5) / n);
    shade[i] = (shag ? 0.32 : 0.42) * skinDark;
    const ca0 = combAt((x + 0.5) / n, (y + 0.5) / n);
    c2[i] = Math.cos(2 * ca0); s2[i] = Math.sin(2 * ca0);
    fx[i] = Math.cos(ca0); fy[i] = Math.sin(ca0);
  }
  const rnd = (a, b) => (hash(a, b, 461) + 1) / 2;
  const depthK = shag ? 0.5 : 0.36, crossK = shag ? 0.12 : 0.04, stepPx = 0.6;
  // The way the hair lies at a point: the comb, swung by the strokes painted there.
  const steerTo = (a, u, v) => {
    if (!brush) return a;
    const i = at(u, v), w = brush.w[i];
    if (w <= 0) return a;
    const vx = (1 - w) * Math.cos(a) + w * brush.cx[i], vy = (1 - w) * Math.sin(a) + w * brush.cy[i];
    return Math.atan2(vy, vx);
  };
  const P = 8, rec = keep ? new Float32Array((under + guards) * (P * 3 + 4)) : null;
  let nrec = 0;
  for (let f = 0; f < under + guards; f++) {
    const isGuard = f >= under;
    const ru = rnd(f, 1), rv = rnd(f, 2), L0 = labelAt(ru, rv), RK = root ? rootKey(ru, rv) : 0;
    const zl = L0 > 0 ? 0.4 + (zones[L0 - 1].puff ?? 0.6) : 1;
    const mt = mats ? clamp01((mats[at(ru, rv)] - (1.3 - 1.8 * matted)) * 1.5) : 0;
    if (patches && rnd(f, 23) > 1 - patchy * (1 - sst(-0.6, 0.6, patches[at(ru, rv)]))) continue;
    let L = Lt * (1 + lenVar * 0.714 * (2 * rnd(f, 3) - 1)) * zl * (isGuard ? 1.55 : 1) * (1 - 0.35 * mt);
    // Groomed: only where the model is, thinned by density, cut or grown by length; lifted hair
    // stands up, so from above it looks shorter.
    let clump = 0, lift = liftG;
    if (liftG > 0) L *= 1 - 0.45 * liftG;
    if (GR) {
      const k = gi(ru, rv);
      if (!GR.cover[k] || rnd(f, 21) * dMore > GR.dens[k]) continue;
      if (GR.uvs) { const q = GR.uvs[k]; if (rnd(f, 61) * GR.uvMore * q * q > 1) continue; L *= q; }
      clump = GR.clump[k]; lift = Math.min(1, liftG + GR.lift[k]);
      L *= GR.len[k] * (1 - 0.45 * GR.lift[k]);
      if (L * n < 1) continue;
    }
    const combR = combAt(ru, rv);
    let a, lat = 0, lat2 = 0, tone;
    if (shag) {
      a = combR + curl * Math.PI * hash(f, 4, 463) * spreadK + curl * 0.8 * flow[at(ru, rv)] * (1 - 0.8 * combK) + (whorl ? whorls * 2.4 * whorl[at(ru, rv)] : 0);
      a = steerTo(a, ru, rv);
      if (flyK > 0 && rnd(f, 31) < flyK) a += 0.9 * hash(f, 33, 471);    // a flyaway goes its own way
      tone = 1 + 0.12 * cvar * hash(f, 11, 467);
      if (shagLock > 0) { const [, , , , cx, cy] = voronoi(ru, rv, LC, 0.45, 433); lat = (ru - cx) * -Math.sin(a) + (rv - cy) * Math.cos(a); }
      if (clump2G > 0) { const [, , , , sx, sy] = voronoi(ru, rv, LC2, 0.45, 439); lat2 = (ru - sx) * -Math.sin(a) + (rv - sy) * Math.cos(a); }
    } else {
      // Hairs gather into locks: each lock leans its own way, and its hairs draw together at the tips.
      const [, , ci, cj, cx, cy] = voronoi(ru, rv, LC, 0.45, 433);
      a = steerTo(combAt(cx, cy) + (0.25 * hash(ci, cj, 435) + curl * 1.2 * flow[at(cx, cy)] * (1 - 0.8 * combK)) * spreadK + (whorl ? whorls * 2.4 * whorl[at(cx, cy)] : 0), cx, cy) + (isGuard ? 0.2 : 0.12) * hash(f, 7, 469) * spreadK;
      if (flyK > 0 && rnd(f, 31) < flyK) a += 0.9 * hash(f, 33, 471);    // a flyaway goes its own way
      lat = (ru - cx) * -Math.sin(a) + (rv - cy) * Math.cos(a);
      if (clump2G > 0) { const [, , , , sx, sy] = voronoi(ru, rv, LC2, 0.45, 439); lat2 = (ru - sx) * -Math.sin(a) + (rv - sy) * Math.cos(a); }
      tone = 1 + (0.05 * hash(f, 11, 467) + 0.05 * hash(ci, cj, 437) * (1 + 3 * partK)) * cvar;
      // clumped: the hairs at a lock's edge lie in the parting to the next, in its shadow
      if (partK > 0) tone *= 1 - partK * 0.45 * Math.min(1, Math.abs(lat) * LC * 2.2);
    }
    if (mt > 0) {
      // Matted: pressed flat along one sweep, clumped tight and a little darker.
      // Groomed coats keep the groom's lie: the mats sway it a little instead of turning it.
      const ma = combR + (GR ? 0.5 : 2.2) * matFlow[at(ru, rv)];
      a = Math.atan2((1 - mt) * Math.sin(a) + mt * Math.sin(ma), (1 - mt) * Math.cos(a) + mt * Math.cos(ma));
      lat *= 1 + 0.5 * mt;
      tone *= 1 - 0.22 * mt;
    }
    const dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
    const amp = curl * L * (shag ? 0.07 : isGuard ? 0.03 : 0.06), waves = (shag ? 0.5 + 0.9 * rnd(f, 5) : 1 + 1.5 * rnd(f, 5)) / curlSize, ph = rnd(f, 6) * 2 * Math.PI;
    const gv = greys > 0 && rnd(f, 41) < greys ? (rnd(f, 42) < 0.5 ? 1 : 2) : 0;    // grey or white hair
    const layer = rnd(f, 9), steps = Math.max(2, Math.ceil((L * n) / stepPx)), sidF = rnd(f, 13);
    const rpx = Rt * n * (isGuard ? 1.5 : 1), R = Math.ceil(rpx + 0.5);
    const lift0 = (isGuard ? 0.22 : 0) - 0.12 * mt + 0.45 * lift, flat = 1 - 0.55 * mt, gather = 0.9 * clumpG + 0.4 * mt + 0.9 * clump;
    let ox = ru * n, oy = rv * n, out = nrec * (P * 3 + 4), nj = 0;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const side = (shag ? -lat * 0.9 * shagLock * t ** 1.5 : -lat * gather * t ** 1.5) - lat2 * 0.9 * clump2G * t ** 1.5 + amp * Math.sin(2 * Math.PI * waves * t + ph);
      const X = (ru + dx * L * t + px * side) * n, Y = (rv + dy * L * t + py * side) * n;
      const ang = k ? Math.atan2(Y - oy, X - ox) : a;
      ox = X; oy = Y;
      const zc = (shag ? 0.3 + 0.5 * layer + 0.2 * Math.sin(Math.PI * t) : 0.2 + 0.3 * layer + 0.5 * Math.sin(Math.PI * 0.5 * t)) * flat + lift0 * (lift > 0 ? t : 1);
      let sh = shag ? (0.55 + 0.45 * Math.min(1, t * 4)) * tone : (0.58 + 0.42 * t ** 0.6) * tone + 0.08 * t ** 6;
      if (isGuard) sh *= 0.92;
      const tp = tipAmt * clamp01((t - 0.5) / 0.4) ** 1.5;
      const r = rpx * (1 - (1 - tipW) * t * t) + 0.15; // root to tip: narrows to tipW of the root
      const nx = -Math.sin(ang), ny = Math.cos(ang), cc = Math.cos(2 * ang), ss = Math.sin(2 * ang), ca = Math.cos(ang), sa = Math.sin(ang);
      const top = depthK * zc + crossK; // the strand's top, across its whole width (for the 3D shells)
      // Eight points along the strand, for real hair in Blender: tile u, v and height off the surface.
      while (rec && nj < P && Math.round((nj * steps) / (P - 1)) === k) {
        rec[out + nj * 3] = X / n; rec[out + nj * 3 + 1] = Y / n;
        rec[out + nj * 3 + 2] = (shag ? 0.3 * Math.sin(Math.PI * t) : 0.45 * Math.sin(Math.PI * 0.5 * t) * (0.6 + 0.4 * layer)) * Lt * flat;
        nj++;
      }
      for (let d = -R; d <= R; d++) {
        const ad = Math.abs(d);
        if (ad > r + 0.5) continue;
        const q = 1 - (ad / (r + 0.5)) ** 2, sq = Math.sqrt(q);
        const xi = Math.round(X + nx * d), yi = Math.round(Y + ny * d);
        const i = (((yi % n) + n) % n) * n + (((xi % n) + n) % n);
        const z = depthK * zc + crossK * sq;
        if (z <= Z[i]) continue;
        // Soft hairs: only a faint darkening toward the edge, so they do not read as outlined.
        let sv = sh * (shag ? 0.75 + 0.25 * sq : 0.9 + 0.1 * sq);
        if (opac < 1) sv = shade[i] + (sv - shade[i]) * opac;            // a fainter hair shows what is under it
        // Shag yarn is plied: twisted strands show as slanted stripes along it.
        if (shag) sv *= 0.82 + 0.18 * Math.sin(2 * Math.PI * ((k * stepPx) / (2.4 * rpx) + (d / Math.max(1, rpx)) * 0.8));
        Z[i] = z; shade[i] = sv; lab[i] = L0; c2[i] = cc; s2[i] = ss; fx[i] = ca; fy[i] = sa;
        tip[i] = tp; gloss[i] = isGuard ? 1 : 0; loft[i] = top; if (sid) sid[i] = sidF; if (root) root[i] = RK;
        if (grey) grey[i] = gv;
      }
    }
    if (rec) {
      // Root colour comes later (it needs the palette); store the label, the radius and the guard flag.
      rec[out + P * 3] = L0; rec[out + P * 3 + 1] = Rt * (isGuard ? 1.5 : 1); rec[out + P * 3 + 2] = isGuard ? 1 : 0; rec[out + P * 3 + 3] = tone;
      nrec++;
    }
  }
  h.set(Z);
  if (depthG !== 0) {
    // Depth: what lies low under its neighbours (the gaps between locks) darker, or flatter below 0.5.
    const zl = blur(Z, n, Math.max(2 / n, Lt * 0.3));
    for (let i = 0; i < N; i++) shade[i] *= Math.max(0.3, 1 - 1.2 * depthG * (1 - clamp01(0.55 + 2.2 * (Z[i] - zl[i]))));
  }
  let lmax = 1e-6;
  for (let i = 0; i < N; i++) if (loft[i] > lmax) lmax = loft[i];
  for (let i = 0; i < N; i++) loft[i] /= lmax;
  return { len: (shag ? 0.3 : 0.45) * Lt * (guard > 0 ? 1.25 : 1), strands: rec, P, Lt, tipW };
}

// Animal pelt (ground.pelt): drawn the way real fur is built, not as strokes.
//   - Two coats: a dense, short, wavy underfur, and long, coarse guard hairs lying over it.
//   - The hair follows one smooth flow: each hair is walked step by step along the comb
//     direction where it is, so neighbours run almost parallel and nothing crosses at random.
//   - Guard hairs gather into locks: hairs drawn to the lock's axis toward the tip, and a lock
//     is raised in the middle, so the gaps between locks fall into shadow.
//   - Each hair tapers to a point, is darker at the root and lighter where it is exposed, and
//     guard hairs carry a pale tip band of their own length (grizzled, agouti).
//   - Hairs are drawn anti-aliased (each pixel takes the share of it the hair covers), so they
//     read as fine hair and not as jagged ribbons.
// Outputs are the same per-pixel arrays as strands().
// Drawing the hairs can be shared out across CPU cores (the command-line baker sets this): the map
// is cut into bands of rows and each core draws, in the usual order, only the hairs that reach its
// band and only the pixels inside it, so the result is the same as drawing them all in one go.
let peltParallel = null;
// A groom painted thicker than made (Density above 1, up to 2): the most any place needs, so roots
// are scattered for it and each place keeps its share. 1 for every groom that only thins.
function densMore(GR) {
  if (!GR) return 1;
  if (GR._dm == null) {
    let m = 1;
    for (let i = 0; i < GR.dens.length; i++) if (GR.cover[i] && GR.dens[i] > m) m = GR.dens[i];
    GR._dm = Math.min(2, m);
  }
  return GR._dm;
}
export function setPeltParallel(fn) { peltParallel = fn; }
// One band (rows y0..y1) of the hairs, for a worker: labels is the label of each pixel's centre.
export function peltBand(mat, n, s, labels, F, band) {
  const labelAt = (u, v) => labels[Math.min(n - 1, Math.max(0, Math.floor(v * n))) * n + Math.min(n - 1, Math.max(0, Math.floor(u * n)))];
  pelt(mat, n, s, labelAt, null, F, false, band);
}
function pelt(mat, n, s, labelAt, zones, F, keep, band = null) {
  const g = mat.ground, N = n * n, quick = !!mat.quick;
  const puff = g.puff ?? 0.6, wave = g.curl ?? 0.2, dens = g.density ?? 1;
  const guard = g.guard ?? 0.6, tipAmt = g.tip ?? 0, clumpK = g.clump ?? 0.5, thick = g.thick ?? 1;
  // Clumps in two sizes, as in XGen / Houdini / MetaHuman grooms: small clumps (clump2) gather
  // inside each lock, and a share of guard hairs (stray) fly away from both.
  // Groomed (0 natural .. 1 kept: even lengths, few strays and flyaways, no swirls) and Combed
  // (laid flat along the comb), as on the Motif Loom Hair panel.
  const groomK = g.groomed ?? 0, combK = g.combed ?? 0;
  const clump2 = g.clump2 ?? 0.5, stray = (g.stray ?? 0.03) * (1 - 0.5 * groomK);
  // Softness: real hairs are finer than a pixel and light scatters between them, so a soft coat
  // shows less of each hair: finer hairs, lighter gaps, gentler shade from hair to hair.
  const soft = g.soft ?? 0.6;
  // Depth: the coat's layering at the size of the locks, kept apart from Softness (the size of a
  // hair): the gaps between locks go dark, each hair darkens toward the skin, and the locks stand
  // out in the normals, so the coat reads deep however soft its hairs are.
  const depth = g.depth ?? 0.5;
  // Tip width: how fine the tip is against the root (0.4 as made: to a point).
  const taper = Math.min(0.97, (0.92 * (1 - (g.tipWidth ?? 0.4))) / 0.6);
  // As the Motif Loom Hair panel has them: how much lengths vary, the size of a curl (x its wave),
  // how far hairs stand up, how much each strays from the flow (0.3 as made), swirls in the flow,
  // bare patches, how much hair to hair colour varies (0.25 as made), and how solid a hair is.
  const lenVar = (g.lengthVar ?? 0.35) * (1 - 0.75 * groomK), curlSize = Math.max(0.2, g.curlSize ?? 1), liftG = (g.lift ?? 0) * (1 - combK);
  const spreadK = ((g.spread ?? 0.3) / 0.3) * (1 - 0.6 * groomK) * (1 - 0.4 * combK), whorls = (g.whorls ?? 0) * (1 - 0.7 * groomK), patchy = g.patchy ?? 0;
  const skinDark = 1.5 - (g.skinShadow ?? 0.5);   // the skin between hairs: 0.5 as made, 1 darkest
  const cvar = (g.colourVar ?? 0.25) / 0.25, opac = g.opacity ?? 1, greys = g.greys ?? 0;
  const sst = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const comb = ((g.angle ?? 90) * Math.PI) / 180;
  const GR = mat.groom || null, TT = GR ? GR.T : 1, gA = GR ? groomAngles(GR, comb) : null, gi = GR ? groomIndex(GR) : null;
  const brush = !GR && mat.strokes?.length ? combField(mat.strokes, n) : null;
  const at = (u, v) => Math.min(n - 1, Math.floor(((u % 1) + 1) % 1 * n)) + Math.min(n - 1, Math.floor(((v % 1) + 1) % 1 * n)) * n;
  // The coat's flow: the comb (or groom), swayed slowly across the coat, then by comb strokes.
  const sway = fbm(n, Math.max(3, Math.round(5 * TT)), 2, 401), swayK = (0.12 + 0.3 * wave) * (1 - 0.8 * combK) * (1 - 0.4 * groomK);
  const whorl = whorls > 0 ? fbm(n, Math.max(2, Math.round(3 * TT)), 2, 405) : null;
  const patches = patchy > 0 ? fbm(n, Math.max(3, Math.round(6 * TT)), 3, 409) : null;
  const flowAt = (u, v) => {
    let a = (GR ? gA[gi(((u % 1) + 1) % 1, ((v % 1) + 1) % 1)] : comb) + swayK * sway[at(u, v)] + (whorl ? whorls * 2.4 * whorl[at(u, v)] : 0);
    if (brush) {
      const i = at(u, v), w = brush.w[i];
      if (w > 0) a = Math.atan2((1 - w) * Math.sin(a) + w * brush.cy[i], (1 - w) * Math.cos(a) + w * brush.cx[i]);
    }
    return a;
  };
  const wear = mat.wear || {}, matted = wear.matted ?? 0, wseed = ((wear.seed ?? 1) | 0) * 101;
  const mats = matted > 0 ? fbm(n, Math.round(5 * TT), 3, wseed + 7) : null;
  const { h, shade, c2, s2, lab, tip, gloss, loft, fx, fy, sid, root, rt, grey } = F;
  const Z = band ? band.Z : new Float32Array(N);
  // Lengths and widths as fractions of the tile. A pixel is 1/n of it.
  const Lg = (0.015 + 0.13 * puff) * s, Lu = Lg * (0.42 + 0.55 * (1 - guard) ** 2);
  const px1 = 1 / n, minR = 0.55 * px1 * (1 - 0.3 * soft);
  const Rg = Math.max(minR, 0.00042 * s * thick * (quick ? 1.6 : 1)), Ru = Math.max(minR * 0.8, Rg * 0.55);
  const cap = Math.min(16, TT * TT) * (quick ? 0.35 : 1);
  // Density below 0.8 thins the coat faster (the hairs overlap, so fewer must go for the skin to show).
  const densN = dens < 0.8 ? 0.8 * (dens / 0.8) ** 2 : dens;
  // An uneven UV layout (groom.uvs, tools/uvscale.mjs): where it is laid out small, hairs are
  // drawn shorter, finer and more of them, so on the model they are the same size everywhere.
  // Roots are scattered for the place that needs the most, and thinned to each place's share.
  const UV = GR && GR.uvs ? GR.uvs : null, uvMax = UV ? GR.uvMax : 1, dMore = densMore(GR), uvMore = (UV ? GR.uvMore : 1) * dMore;
  const nU = Math.round(Math.min(220000 * cap * uvMore, (2.4 * densN) / (Lu * 2 * Ru) * (quick ? 0.35 : 1) * uvMore));
  const nG = Math.round(Math.min(90000 * cap * uvMore, (2.95 * guard * Math.sqrt(densN)) / (Lg * 2 * Rg) * (quick ? 0.35 : 1) * uvMore));
  // Flyaways (Flyaways): hairs of their own, drawn last so they lie over the coat, whatever the
  // share of guard hairs (a coat of underfur alone gets them too). At 0.15, about one hair in
  // eight of a guard coat's count.
  const nF = stray > 0 ? Math.round(Math.min(30000 * cap * uvMore, (0.85 * stray * Math.sqrt(densN)) / (Lg * 2 * Rg) * (quick ? 0.35 : 1) * uvMore)) : 0;
  const LC = Math.max(3, Math.round(1 / (Lg * (0.3 + 0.25 * (1 - clumpK))))); // locks across the tile
  const LC2 = Math.round(LC * 2.6);                                     // small clumps across the tile
  const rnd = (a, b) => (hash(a, b, 491) + 1) / 2;
  const loose = clamp01(puff / 0.55);   // sleek, flat coats lie even: less lean, less shadow between hairs
  // Shared out across cores: the label of every pixel's centre first (what labelAt gives), then the bands.
  let drawn = false;
  if (!band && peltParallel && N >= 512 * 512) {
    const labels = new Uint8Array(N);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) labels[y * n + x] = labelAt((x + 0.5) / n, (y + 0.5) / n);
    drawn = peltParallel({ mat, n, s, F, Z, labels });
    if (drawn) keep = false;
  }
  // In a band: rows by0..by1 only, and only hairs whose root is near enough to reach them.
  const clipRows = !!band, by0 = band ? band.y0 : 0, by1 = band ? band.y1 : n, bv0 = by0 / n, bv1 = by1 / n;
  // How far a hair of length L can reach from its root: its length, the pull toward its clump
  // (up to a lock across) and a few pixels for its width and waves.
  const side = 1.2 / LC + 6 / n;
  const far = (rv, L) => {
    if (!clipRows) return false;
    const r = ((rv % 1) + 1) % 1, reach = 1.1 * L + side;
    let d = Infinity;
    for (const q of [r - 1, r, r + 1]) d = Math.min(d, q < bv0 ? bv0 - q : q > bv1 ? q - bv1 : 0);
    return d > reach;
  };
  // Guard strands kept (for the realistic pass): as many as are drawn, which on an uneven layout
  // is about the plain count, not the roots scattered.
  const recN = uvMore > 1 ? Math.ceil(((nG + nF) / uvMore) * 2 * dMore) + 64 : nG + nF;
  const P = 8, rec = keep ? new Float32Array(Math.max(1, recN) * (P * 3 + 4)) : null;
  let nrec = 0;
  if (!drawn) {
  // Skin between the hairs: dark.
  for (let y = by0; y < by1; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
    lab[i] = labelAt(u, v);
    if (root) root[i] = rootKey(u, v);
    shade[i] = (0.3 + 0.3 * soft) * skinDark;
    const a = flowAt(u, v);
    c2[i] = Math.cos(2 * a); s2[i] = Math.sin(2 * a); fx[i] = Math.cos(a); fy[i] = Math.sin(a);
  }
  const step = 0.7 * px1;
  // One hair, root (ru, rv) to tip, written into the arrays.
  const hair = (f, isG, ru, rv, L, R, ci, cj, cx, cy, sx = 0, sy = 0, ck = clumpK, fly = false) => {
    const L0 = labelAt(((ru % 1) + 1) % 1, ((rv % 1) + 1) % 1), RK = root ? rootKey(((ru % 1) + 1) % 1, ((rv % 1) + 1) % 1) : 0;
    const mt = mats ? clamp01((mats[at(ru, rv)] - (1.3 - 1.8 * matted)) * 1.5) : 0;
    const off = ((isG ? 0.08 * (0.4 + 0.6 * loose) : 0.35 * (0.5 + 0.5 * loose)) * hash(f, 7, 493) + (isG ? 0.32 * (0.25 + 0.75 * loose) * hash(ci, cj, 435) : 0)) * spreadK // its own lean, and its lock's
      + (fly ? (0.6 + 0.6 * rnd(f, 34)) * Math.sign(hash(f, 33, 499) || 1) : 0);   // a flyaway goes its own way, 35-70 degrees off
    const gv = greys > 0 && rnd(f, 41) < greys ? (rnd(f, 42) < 0.5 ? 1 : 2) : 0;   // grey or white hair
    const wAmp = fly ? 0.1 * L : (isG ? 0.25 + 1.2 * wave * wave : 1.1) * wave * L * 0.12, wN = (fly ? 0.25 + 0.2 * rnd(f, 5) : isG ? 0.6 + rnd(f, 5) : 2 + 3 * rnd(f, 5)) / curlSize, wPh = rnd(f, 6) * 6.283;
    // Each lock its own shade, more so the more the hair gathers into locks (Clumps).
    const tone = (fly ? 1.1 : 1) * (1 + 0.16 * cvar * (0.45 + 0.55 * loose) * hash(f, 11, 495)) * (1 + (0.03 + 0.1 * ck) * cvar * (0.4 + 0.6 * loose) * hash(ci, cj, 497)) * (1 - 0.25 * mt);
    // pale tip band, as a share of the length; past Frosted tips 0.65 it grows longer
    const band = isG ? (0.12 + 0.25 * rnd(f, 12)) * (rnd(f, 14) < 0.85 ? 1 : 0) * Math.max(1, 1 + 1.2 * (tipAmt - 0.65)) : 0;
    const layer = fly ? 0.95 : isG ? 0.4 + 0.12 * rnd(f, 9) : 0.12 + 0.18 * rnd(f, 9);
    const sidF = rnd(f, 13), steps = Math.max(2, Math.ceil(L / step));
    let X = ru, Y = rv, a = flowAt(ru, rv) + off, out = nrec * (P * 3 + 4), nj = 0;
    // Pull toward the lock: the hair's sideways offset from the lock axis, closed toward the tip.
    // Two sizes: the hair first joins its small clump, and the small clumps join the lock. lat is
    // the hair's offset from the lock's axis, latS its small clump's; tip is where it ends up.
    let lat = 0, latS = 0;
    if (isG) {
      const a0 = flowAt(cx, cy), nx0 = -Math.sin(a0), ny0 = Math.cos(a0);
      lat = (ru - cx) * nx0 + (rv - cy) * ny0;
      latS = (sx - cx) * nx0 + (sy - cy) * ny0;
    }
    const pull = isG && !fly ? Math.min(0.95, ck * (1.4 + 0.3 * mt)) : 0;
    const pull2 = isG && !fly ? Math.min(0.95, clump2 * (1.2 + 0.3 * mt)) : 0;
    const shift = latS * (1 - pull) + (lat - latS) * (1 - pull2) * (1 - pull) - lat;
    let pside = 0;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      if (k) {
        const fa = flowAt(X, Y) + off;
        // Turn gently toward the flow where the hair now is (hairs are stiff: they bend slowly).
        let d = fa - a; d = Math.atan2(Math.sin(d), Math.cos(d));
        a += d * (fly ? 0.03 : isG ? 0.12 : 0.25);
        const side = wAmp * Math.sin(6.283 * wN * t + wPh) + shift * (t * t * (3 - 2 * t));
        const ds = side - pside; pside = side;
        X += Math.cos(a) * L / steps - Math.sin(a) * ds;
        Y += Math.sin(a) * L / steps + Math.cos(a) * ds;
      }
      const dir = Math.atan2(Math.sin(a), Math.cos(a));
      // Height: guards ride over the underfur and rise a little toward the tip; a lock is
      // highest along its axis, so locks read round and the gaps sink.
      const sm = t * t * (3 - 2 * t), now = lat + shift * sm;
      const axis = isG ? 1 - Math.min(1, Math.abs(now) / (0.5 / LC)) : 0;
      const axis2 = isG ? 1 - Math.min(1, Math.abs(now - latS * (1 - pull * sm)) / (0.5 / LC2)) : 0;
      // Clumps (ck) and Small clumps round each lock up along its axis, so the locks read in the
      // normals and the depth even on a short coat, where the underfur fills the gaps.
      const z = (layer + (isG ? 0.6 : 0.1) * Math.sin(1.571 * t) + 0.5 * liftG * t + (isG ? (0.1 + 0.5 * ck) * axis + 0.4 * clump2 * axis2 : 0)) * (1 - 0.5 * mt);
      // Light: darker at the root (shadowed by the hairs above), lighter where exposed; the edges of
      // a lock, where it parts from the next, darker the more the hair is clumped.
      const lit = (isG ? 0.6 + 0.15 * (1 - loose) + (0.55 - 0.2 * (1 - loose)) * t ** 0.7 : 0.55 + 0.15 * (1 - loose) + 0.3 * t) * (1 - 0.4 * depth * (1 - t) ** 2)
        * (isG ? (1 - 0.3 * ck * (1 - axis) * (1 - 0.5 * t)) * (1 - 0.15 * clump2 * (1 - axis2)) : 1 - 0.12 * clumpK);
      const tp = band > 0 ? Math.min(1, tipAmt * 1.25) * clamp01((t - (1 - band)) / (band * 0.3)) * (1 - 0.35 * clamp01((t - 0.93) / 0.07))
        : !isG && tipAmt > 0.65 ? (tipAmt - 0.65) * 2.2 * clamp01((t - 0.5) / 0.45) ** 1.5 : 0;   // and the underfur frosts too
      const r = R * (1 - taper * t ** 1.6);                           // tapers toward the tip (Tip width)
      const rp = r * n, cxp = X * n - 0.5, cyp = Y * n - 0.5, nx = -Math.sin(a), ny = Math.cos(a);
      const ext = Math.ceil(rp + 1);
      const ix0 = Math.floor(cxp), iy0 = Math.floor(cyp);
      for (let yy = iy0 - ext + 1; yy <= iy0 + ext; yy++) {
        if (clipRows) { const ry = ((yy % n) + n) % n; if (ry < by0 || ry >= by1) continue; }
        for (let xx = ix0 - ext + 1; xx <= ix0 + ext; xx++) {
        const ddx = xx - cxp, ddy = yy - cyp;
        const across = Math.abs(ddx * nx + ddy * ny), along = Math.abs(ddx * ny - ddy * nx);
        if (along > 0.75) continue;
        const c = clamp01(rp + 0.5 - across) * (rp < 0.5 ? rp * 2 : 1);
        if (c <= 0.02) continue;
        const i = (((yy % n) + n) % n) * n + (((xx % n) + n) % n);
        const zz = z + 0.02 * (1 - across / (rp + 0.5));
        if (zz < Z[i] - 0.015) continue;                               // hidden under a hair on top
        const q = Math.min(1, c * 1.15) * opac;
        const sv = lit * tone * (0.9 + 0.1 * (1 - across / (rp + 0.5)));
        shade[i] += (sv - shade[i]) * q;
        tip[i] += (tp - tip[i]) * q;
        if (c >= 0.5) {
          Z[i] = Math.max(Z[i], zz); lab[i] = L0; c2[i] = Math.cos(2 * dir); s2[i] = Math.sin(2 * dir);
          fx[i] = Math.cos(dir); fy[i] = Math.sin(dir); gloss[i] = isG ? 1 : 0; loft[i] = z; if (sid) sid[i] = sidF; if (root) root[i] = RK; if (rt) rt[i] = t;
          if (grey) grey[i] = gv;
        }
        }
      }
      while (rec && isG && nrec < recN && nj < P && Math.round((nj * steps) / (P - 1)) === k) {
        rec[out + nj * 3] = X; rec[out + nj * 3 + 1] = Y; rec[out + nj * 3 + 2] = 0.5 * Math.sin(1.571 * t) * Lg * (0.6 + 0.4 * layer);
        nj++;
      }
    }
    if (rec && isG && nrec < recN) {
      rec[out + P * 3] = L0; rec[out + P * 3 + 1] = R; rec[out + P * 3 + 2] = 1; rec[out + P * 3 + 3] = tone;
      nrec++;
    }
  };
  let gS = 1;                                                            // the last hair's layout size
  const groomed = (f, ru, rv, L) => {
    gS = 1;
    if (patches && rnd(f, 23) > 1 - patchy * (1 - sst(-0.6, 0.6, patches[at(ru, rv)]))) return 0;
    L *= 1 - 0.45 * liftG;
    if (!GR) return L;
    const k = gi(ru, rv);
    if (!GR.cover[k] || rnd(f, 21) * dMore > GR.dens[k]) return 0;
    if (UV) { gS = UV[k]; if (rnd(f, 61) * GR.uvMore * gS * gS > 1) return 0; L *= gS; }
    L *= GR.len[k] * (1 - 0.45 * GR.lift[k]);
    return L * n < 1 ? 0 : L;
  };
  // Underfur first, then the guard hairs over it.
  for (let f = 0; f < nU; f++) {
    const ru = rnd(f, 1), rv = rnd(f, 2);
    if (far(rv, 2 * Lu * 1.4 * uvMax)) continue;
    const L = groomed(f, ru, rv, Lu * (1 + lenVar * 1.14 * (2 * rnd(f, 3) - 1)));
    if (L > 0 && !far(rv, L)) hair(f, false, ru, rv, L, Ru * (0.8 + 0.4 * rnd(f, 4)) * gS, 0, 0, 0, 0);
  }
  for (let f = 0; f < nG; f++) {
    const id = f + 7919 * 31, ru = rnd(id, 1), rv = rnd(id, 2);
    const fly = false;                   // the flyaways are drawn after, on their own
    const L = groomed(id, ru, rv, Lg * (0.975 + lenVar * 0.8 * (2 * rnd(id, 3) - 1)));
    if (!(L > 0) || far(rv, L)) continue;
    const [, , ci, cj, cx, cy] = voronoi(ru, rv, LC, 0.45, 433);
    const [, , , , sx, sy] = voronoi(ru, rv, LC2, 0.45, 439);
    // Clump painted on the groom (the Clump brush, or the Fur clump channel in Painter) adds to it.
    const ck = GR ? Math.min(1, clumpK + GR.clump[gi(((ru % 1) + 1) % 1, ((rv % 1) + 1) % 1)]) : clumpK;
    hair(id, true, ru, rv, L, Rg * (0.75 + 0.5 * rnd(id, 4)) * (fly ? 0.8 : 1) * gS, ci, cj, cx, cy, sx, sy, ck, fly);
  }
  for (let f = 0; f < nF; f++) {
    const id = f + 104729 * 7, ru = rnd(id, 1), rv = rnd(id, 2);
    const L = groomed(id, ru, rv, Lg * (1.05 + 0.35 * rnd(id, 3)));
    if (!(L > 0) || far(rv, L)) continue;
    hair(id, true, ru, rv, L, Rg * (0.55 + 0.35 * rnd(id, 4)) * gS, 0, 0, ru, rv, ru, rv, 0, true);
  }
  }
  if (band) return null;
  // Depth: what lies low under its neighbours gets less light (the gaps between locks go dark).
  const zb = blur(Z, n, Math.max(1.5 / n, Lg * 0.08));
  for (let i = 0; i < N; i++) {
    const occl = clamp01(0.62 + 1.4 * (Z[i] - zb[i]));
    shade[i] *= 1 - 0.38 * (1 - 0.6 * soft) * (0.4 + 0.6 * loose) * (1 - occl);
  }
  // The coat's colour is the colour it shows overall: a white fox is white, not grey. Light and
  // shade vary around 1 instead of only darkening it.
  let sum = 0;
  for (let i = 0; i < N; i++) sum += shade[i];
  const lift = 0.92 / Math.max(0.2, sum / N);
  const con = 1 - 0.5 * soft;
  for (let i = 0; i < N; i++) shade[i] = Math.min(1.25, 0.92 + (shade[i] * lift - 0.92) * con);
  // A thin coat (Density under 0.8) shows the skin between its hairs, in their shadow.
  if (dens < 0.8) for (let i = 0; i < N; i++) if (Z[i] <= 0) shade[i] *= 1 - 1.8 * (0.8 - dens) * (0.6 + 0.4 * (skinDark - 0.5));
  if (depth > 0) {
    // Lock-sized shadow: what lies below the coat round it (the gaps between locks, the skin) goes dark.
    const zl = blur(Z, n, Math.max(2 / n, Lg * 0.3));
    for (let i = 0; i < N; i++) shade[i] *= 1 - 0.5 * depth * (1 - clamp01(0.55 + 2.2 * (Z[i] - zl[i])));
  }
  h.set(Z);
  let lmax = 1e-6;
  for (let i = 0; i < N; i++) if (loft[i] > lmax) lmax = loft[i];
  for (let i = 0; i < N; i++) loft[i] /= lmax;
  return { len: 0.45 * Lg, strands: rec ? rec.subarray(0, nrec * (P * 3 + 4)) : null, P, Lt: Lg, tipW: 0.08, pelt: true };
}

// Curly locks, as in sheepskin or Mongolian lamb: each lock is a bundle of fine fibres twisted
// round one shared path that is crimped into tight waves. Toward the tip the fibres fan apart,
// thin out and stray, so the ends go wispy. Locks overlap, over a soft undercoat of short fluff.
function locks(mat, n, s, labelAt, zones, F, keep) {
  const g = mat.ground, N = n * n;
  const puff = g.puff ?? 0.7, curl = g.curl ?? 0.8, dens = g.density ?? 1;
  const tipAmt = g.tip ?? 0, comb = ((g.angle ?? 90) * Math.PI) / 180;
  // Every fur setting, each as made at its default: Clumps (how tight a lock is), Small clumps (how
  // close its fibres stay), Flyaways (stray fibres), Depth, Guard hairs (a share of longer, straighter
  // locks), and the Motif Loom Hair panel's.
  const groomK = g.groomed ?? 0, combK = g.combed ?? 0;
  const lockW = 1 - 0.8 * ((g.clump ?? 0.5) - 0.5), fibreK = 1 - 0.8 * ((g.clump2 ?? 0.5) - 0.5);
  const strayShare = Math.min(0.6, 0.12 * ((g.stray ?? 0.03) / 0.03)) * (1 - groomK), depthG = (g.depth ?? 0.5) - 0.5, guardG = g.guard ?? 0;
  const lenVar = (g.lengthVar ?? 0.35) * (1 - 0.75 * groomK), curlSize = Math.max(0.2, g.curlSize ?? 1), liftG = (g.lift ?? 0) * (1 - combK);
  const spreadK = ((g.spread ?? 0.3) / 0.3) * (1 - 0.6 * groomK) * (1 - 0.4 * combK), whorls = (g.whorls ?? 0) * (1 - 0.7 * groomK);
  const patchy = g.patchy ?? 0, opac = g.opacity ?? 1, cvar = (g.colourVar ?? 0.25) / 0.25, greys = g.greys ?? 0, skinDark = 1.5 - (g.skinShadow ?? 0.5);
  const sst = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const GR = mat.groom || null, TT = GR ? GR.T : 1, gA = GR ? groomAngles(GR, comb) : null, gi = GR ? groomIndex(GR) : null;
  const combAt = GR ? (u, v) => gA[gi(u, v)] : () => comb;
  const Lt = (0.05 + 0.13 * puff) * s;                                   // lock length
  const thick = g.thick ?? 1, tipW = Math.max(0.05, Math.min(1, g.tipWidth ?? 0.3));
  const Rf = (0.0011 * s * thick) / Math.sqrt(dens);                     // fibre radius
  const fan = 0.4 + 2.6 * (1 - tipW);                                    // how far the tips split
  const flow = fbm(n, Math.round(3 * TT), 2, 401);
  const whorl = whorls > 0 ? fbm(n, Math.max(2, Math.round(3 * TT)), 2, 405) : null;
  const patches = patchy > 0 ? fbm(n, Math.max(3, Math.round(6 * TT)), 3, 409) : null;
  const wear = mat.wear || {}, matted = wear.matted ?? 0, wseed = ((wear.seed ?? 1) | 0) * 101;
  const mats = matted > 0 ? fbm(n, Math.round(5 * TT), 3, wseed + 7) : null, matFlow = matted > 0 ? fbm(n, Math.round(2 * TT), 2, wseed + 8) : null;
  const brush = !GR && mat.strokes?.length ? combField(mat.strokes, n) : null;
  const at = (u, v) => Math.min(n - 1, Math.floor(((u % 1) + 1) % 1 * n)) + Math.min(n - 1, Math.floor(((v % 1) + 1) % 1 * n)) * n;
  const { h, shade, c2, s2, lab, tip, gloss, loft, fx, fy, sid, root, grey } = F;
  const Z = new Float32Array(N), fz = fbm(n, Math.round(64 * TT), 3, 471);
  // Undercoat: short crimped fluff, so the gaps between locks read soft, not as holes.
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    lab[i] = labelAt((x + 0.5) / n, (y + 0.5) / n);
    if (root) root[i] = rootKey((x + 0.5) / n, (y + 0.5) / n);
    shade[i] = (0.5 + 0.1 * fz[i]) * skinDark;
    tip[i] = tipAmt * 0.25;
    const ca0 = combAt((x + 0.5) / n, (y + 0.5) / n);
    c2[i] = Math.cos(2 * ca0); s2[i] = Math.sin(2 * ca0);
    fx[i] = Math.cos(ca0); fy[i] = Math.sin(ca0);
  }
  const rnd = (a, b) => (hash(a, b, 479) + 1) / 2;
  const steerTo = (a, u, v) => {
    if (!brush) return a;
    const i = at(u, v), w = brush.w[i];
    if (w <= 0) return a;
    const vx = (1 - w) * Math.cos(a) + w * brush.cx[i], vy = (1 - w) * Math.sin(a) + w * brush.cy[i];
    return Math.atan2(vy, vx);
  };
  const W0 = 0.085 * Lt;                                                 // a lock's half width
  // An uneven UV layout and a groom painted thicker than made: see the pelt's hairs.
  const dMore = densMore(GR), uvMore = (GR && GR.uvs ? GR.uvMore : 1) * dMore;
  const big = Math.min(40000 * Math.min(16, TT * TT) * uvMore, Math.round((1.9 * dens) / (Lt * 2 * W0) * uvMore));
  const fluff = Math.round(big * 0.7), total = big + fluff;
  // Draft (mat.quick, for previews while a slider moves): a third of the fibres, thicker, in longer steps.
  const quick = !!mat.quick, P = 8, depthK = 0.5, stepPx = quick ? 1.1 : 0.6;
  const recs = [];
  for (let f = 0; f < total; f++) {
    const small = f >= big;                                              // a short fluff lock
    const ru = rnd(f, 1), rv = rnd(f, 2), L0 = labelAt(ru, rv), RK = root ? rootKey(ru, rv) : 0;
    const zl = L0 > 0 ? 0.4 + (zones[L0 - 1].puff ?? 0.6) : 1;
    const mt = mats ? clamp01((mats[at(ru, rv)] - (1.3 - 1.8 * matted)) * 1.5) : 0;
    if (patches && rnd(f, 23) > 1 - patchy * (1 - sst(-0.6, 0.6, patches[at(ru, rv)]))) continue;
    const isG = !small && guardG > 0 && rnd(f, 43) < guardG * 0.35;          // a guard lock: longer and straighter
    let L = Lt * (1 + lenVar * (2 * rnd(f, 3) - 1)) * zl * (small ? 0.32 : 1) * (1 - 0.35 * mt) * (isG ? 1.4 : 1) * (1 - 0.4 * liftG);
    let glift = liftG;
    if (GR) {
      const k = gi(ru, rv);
      if (!GR.cover[k] || rnd(f, 21) * dMore > GR.dens[k]) continue;
      if (GR.uvs) { const q = GR.uvs[k]; if (rnd(f, 61) * GR.uvMore * q * q > 1) continue; L *= q; }
      glift = Math.min(1, liftG + GR.lift[k]);
      L *= GR.len[k] * (1 - 0.4 * GR.lift[k]);
      if (L * n < 1) continue;
    }
    const combR = combAt(ru, rv);
    let a = combR + (0.2 + 0.4 * curl) * Math.PI * hash(f, 4, 481) * (small ? 2 : 1) * spreadK + curl * 0.8 * flow[at(ru, rv)] * (1 - 0.8 * combK) + (whorl ? whorls * 2.4 * whorl[at(ru, rv)] : 0);
    a = steerTo(a, ru, rv);
    if (mt > 0) { const ma = combR + (GR ? 0.5 : 2.2) * matFlow[at(ru, rv)]; a = Math.atan2((1 - mt) * Math.sin(a) + mt * Math.sin(ma), (1 - mt) * Math.cos(a) + mt * Math.cos(ma)); }
    const dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
    // The crimp: tight waves along the lock, a little helical, so each turn catches the light.
    const waves = (1.5 + 4.5 * curl) * (0.8 + 0.4 * rnd(f, 5)) * (small ? 0.7 : 1) * (isG ? 0.4 : 1) / curlSize;
    const W = W0 * (L / Lt) * (0.75 + 0.5 * rnd(f, 8)) * (small ? 0.6 : 1) * lockW;
    const gv = greys > 0 && rnd(f, 41) < greys ? (rnd(f, 42) < 0.5 ? 1 : 2) : 0;   // a grey or white lock
    const A = W * (0.3 + 1.1 * curl) * (1 - 0.5 * mt), ph = rnd(f, 6) * 2 * Math.PI;
    const tw = 0.6 + 1.2 * rnd(f, 7), layer = rnd(f, 9) * (small ? 0.35 : 1) + 0.4 * glift;
    const tone = (1 + 0.1 * cvar * hash(f, 11, 483)) * (1 - 0.22 * mt) * (small ? 0.88 : 1);
    const K = Math.max(3, Math.min(48, Math.round(W / (Rf * 0.65) / (quick ? 3 : 1))));
    // The crimp is a coil seen from above: it loops back along the lock as well as side to side.
    const Aa = A * (0.1 + 0.9 * curl * curl), flat = 1 - 0.55 * mt, arc = 1 + (2 * Math.PI * waves * (A + Aa)) / Math.max(1e-6, L) * 0.75;
    for (let j = 0; j < K; j++) {
      const fj = f * 31 + j, stray = rnd(fj, 21) < strayShare;
      const oj = ((j + 0.5) / K) * 2 - 1, th = rnd(fj, 22) * 2 * Math.PI;
      const Lj = L * (0.78 + 0.27 * rnd(fj, 23)) * (stray ? 1.08 : 1);
      const pj = (rnd(fj, 24) - 0.5) * (stray ? 5 : 2);                  // its own crimp phase, near the tip
      const ftone = 0.82 + 0.3 * rnd(fj, 27), sidF = rnd(fj, 25), rpx = Rf * n * (0.8 + 0.4 * rnd(fj, 26)) * (quick ? 1.7 : 1), R = Math.ceil(rpx + 0.5);
      const steps = Math.max(2, Math.ceil((Lj * arc * n) / stepPx));
      const rec = keep && !small ? new Float32Array(P * 3 + 4) : null;
      let ox = ru * n, oy = rv * n, nj = 0;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, sp = clamp01((t - 0.55) / 0.45), split = sp * sp;
        const phi = 2 * Math.PI * waves * t * (Lj / L) + ph + pj * split;
        // Twisted round the lock's path; pinched at the root, fanned and frayed at the tip.
        const spread = W * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.6)) + fan * split * (stray ? 2.5 : 1)) * fibreK;
        const tq = th + 2 * Math.PI * tw * t, lat = oj * spread * Math.cos(tq) + (oj * 0.3 + Math.sin(th)) * spread * 0.5 * Math.sin(tq);
        const side = A * Math.sin(phi) + lat;
        const along = Lj * t + Aa * (Math.cos(phi) - Math.cos(ph)) * Math.min(1, t * 6);
        const X = (ru + dx * along + px * side) * n, Y = (rv + dy * along + py * side) * n;
        const ang = k ? Math.atan2(Y - oy, X - ox) : a;
        ox = X; oy = Y;
        const cphi = Math.cos(phi);
        const zc = ((0.22 + 0.5 * layer + 0.28 * Math.sin(Math.PI * Math.min(1, t * 1.2))) * flat + 0.12 * cphi + 0.06 * Math.sin(tq)) * (1 - 0.3 * split);
        const sh = (0.5 + 0.5 * Math.min(1, t * 3)) * tone * (0.78 + 0.3 * Math.max(0, cphi)) * (0.9 + 0.1 * Math.sin(tq)) * ftone;
        const tp = tipAmt * clamp01((t - 0.45) / 0.45) ** 1.3;
        const r = rpx * (1 - 0.55 * split) + 0.15;
        const nx = -Math.sin(ang), ny = Math.cos(ang), cc = Math.cos(2 * ang), ss = Math.sin(2 * ang);
        const top = depthK * zc + 0.04;
        while (rec && nj < P && Math.round((nj * steps) / (P - 1)) === k) {
          rec[nj * 3] = X / n; rec[nj * 3 + 1] = Y / n; rec[nj * 3 + 2] = Math.max(0, 0.4 * zc) * Lt;
          nj++;
        }
        for (let d = -R; d <= R; d++) {
          const ad = Math.abs(d);
          if (ad > r + 0.5) continue;
          const q = 1 - (ad / (r + 0.5)) ** 2, sq = Math.sqrt(q);
          const xi = Math.round(X + nx * d), yi = Math.round(Y + ny * d);
          const i = (((yi % n) + n) % n) * n + (((xi % n) + n) % n);
          const z = depthK * zc + 0.04 * sq;
          if (z <= Z[i]) continue;
          const sv = sh * (0.9 + 0.1 * sq);
          Z[i] = z; shade[i] = opac < 1 ? shade[i] + (sv - shade[i]) * opac : sv; lab[i] = L0; c2[i] = cc; s2[i] = ss; fx[i] = dx; fy[i] = dy;
          tip[i] = tp; gloss[i] = isG ? 1 : 0; loft[i] = top; if (sid) sid[i] = sidF; if (root) root[i] = RK;
          if (grey) grey[i] = gv;
        }
      }
      if (rec) { rec[P * 3] = L0; rec[P * 3 + 1] = Rf; rec[P * 3 + 2] = 0; rec[P * 3 + 3] = tone; recs.push(rec); }
    }
  }
  h.set(Z);
  if (depthG !== 0) {
    const zl = blur(Z, n, Math.max(2 / n, Lt * 0.3));
    for (let i = 0; i < N; i++) shade[i] *= Math.max(0.3, 1 - 1.2 * depthG * (1 - clamp01(0.55 + 2.2 * (Z[i] - zl[i]))));
  }
  let lmax = 1e-6;
  for (let i = 0; i < N; i++) if (loft[i] > lmax) lmax = loft[i];
  for (let i = 0; i < N; i++) loft[i] /= lmax;
  let rec = null;
  if (keep) { rec = new Float32Array(recs.length * (P * 3 + 4)); recs.forEach((r, k) => rec.set(r, k * (P * 3 + 4))); }
  return { len: 0.42 * Lt, strands: rec, P, Lt, tipW, crimp: 1.5 + 4.5 * curl };
}

// Rug constructions: soumak wraps, hooked loops, jute basket weave, Berber loops, high-low cut and
// loop, and moss. Each unit (a wrap, a loop, a block of cords, a sprig) takes one colour, the
// pattern's at its centre, as a weaver or hooker works one colour at a time. Writes the height,
// shade and thread angle into the ground's arrays and returns the colour, labels and roughness.
function rugGround(g, n, cnt, label, cols, zones, h, shade, c2, s2) {
  const N = n * n, col = new Float32Array(N * 3), lab = new Uint8Array(N), roughA = new Float32Array(N);
  const puff = g.puff ?? 0.6, cache = new Map();
  const unit = (key, cu, cv) => { let L = cache.get(key); if (L === undefined) { L = label(cu, cv); cache.set(key, L); } return L; };
  const put = (i, L, hh, sh, rough, ang) => {
    lab[i] = L; h[i] = hh; shade[i] = sh; roughA[i] = rough;
    const c = cols[L]; col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    if (ang !== null) { c2[i] = Math.cos(2 * ang); s2[i] = Math.sin(2 * ang); }
  };
  const fib = fbm(n, Math.min(512, n >> 1), 2, 523);
  let rough = 0.92, sheen = 0.05;
  if (g.type === "soumak") {
    // Rows of slanted wraps, each row slanting the other way: the herringbone of soumak.
    const Cx = cnt.c(BASE.soumak, g.density), Cy = 2 * Math.round(Cx * 0.8);
    for (let y = 0; y < n; y++) {
      const gy = ((y + 0.5) / n) * Cy, cj = Math.floor(gy) % Cy, fv = gy - Math.floor(gy), s = cj % 2 ? 1 : -1;
      const edge = Math.sin(Math.PI * fv) ** 0.35;
      for (let x = 0; x < n; x++) {
        const i = y * n + x, gx = ((x + 0.5) / n) * Cx, ci = Math.floor(gx) % Cx, fu = gx - Math.floor(gx);
        const L = unit(cj * Cx + ci, (ci + 0.5) / Cx, (cj + 0.5) / Cy);
        const t = frac(fu - s * (fv - 0.5) * 0.9);
        const p = Math.sqrt(clamp01(1 - ((t - 0.5) / 0.5) ** 2));
        const ply = 0.86 + 0.14 * Math.sin(2 * Math.PI * (fv * 2.5 + t * 5));
        const tone = 1 + 0.05 * hash(ci, cj, 531);
        put(i, L, 0.1 + 0.26 * puff * p * edge * ply + 0.01 * fib[i], (0.58 + 0.42 * p * edge * ply) * tone, 0.92, Math.atan2(1, s * 0.9));
      }
    }
  } else if (g.type === "hooked") {
    // Rows of loops, each row offset by half a loop, every loop a little different in place and
    // size; the burlap backing shows dark between them.
    const Cy = 2 * Math.round(cnt.c(BASE.hooked, g.density) / 2), Cx = Math.max(2, Math.round(Cy * 0.72));
    for (let y = 0; y < n; y++) {
      const gy = ((y + 0.5) / n) * Cy, cj = Math.floor(gy) % Cy, fv = gy - Math.floor(gy), off = (cj % 2) * 0.5;
      for (let x = 0; x < n; x++) {
        const i = y * n + x, gx = ((x + 0.5) / n) * Cx + off, ci = ((Math.floor(gx) % Cx) + Cx) % Cx, fu = gx - Math.floor(gx);
        const L = unit(cj * Cx + ci, frac((ci + 0.5 - off) / Cx), (cj + 0.5) / Cy);
        const ox = 0.5 + 0.1 * hash(ci, cj, 541), oy = 0.5 + 0.08 * hash(ci, cj, 542), sz = 0.9 + 0.1 * hash(ci, cj, 543);
        // Loops are packed tight: only a little burlap shows, at the corners between them.
        const dx = (fu - ox) / (0.64 * sz), dy = (fv - oy) / (0.6 * sz), d2 = dx * dx + dy * dy;
        const dome = Math.sqrt(clamp01(1 - d2));
        if (dome <= 0) {
          // Burlap between the loops: undyed jute, deep in shadow.
          put(i, 0, 0.02 + 0.01 * fib[i], 0.55 + 0.05 * fib[i], 0.95, 0);
          col[i * 3] = 0.2; col[i * 3 + 1] = 0.15; col[i * 3 + 2] = 0.09;
          continue;
        }
        // The loop's crown: a strip folded over, a soft crease along its length.
        const crease = 1 - 0.18 * Math.exp(-(dy * dy) / 0.04) * dome;
        const tone = 1 + 0.1 * hash(ci, cj, 544);
        put(i, L, 0.06 + 0.34 * puff * dome * crease + 0.012 * fib[i], (0.5 + 0.5 * dome) * crease * tone, 0.9, 0);
      }
    }
  } else if (g.type === "jute") {
    // Basket weave: square blocks of two thick plied cords, the blocks turning a quarter each way.
    const B = cnt.c(BASE.jute, g.density), hair = fbm(n, Math.min(512, n >> 1), 2, 551), mot = fbm(n, 24, 2, 553);
    for (let y = 0; y < n; y++) {
      const gy = ((y + 0.5) / n) * B, bj = Math.floor(gy) % B, fv = gy - Math.floor(gy);
      for (let x = 0; x < n; x++) {
        const i = y * n + x, gx = ((x + 0.5) / n) * B, bi = Math.floor(gx) % B, fu = gx - Math.floor(gx);
        const L = unit(bj * B + bi, (bi + 0.5) / B, (bj + 0.5) / B);
        const across = (bi + bj) % 2 ? fu : fv, along = (bi + bj) % 2 ? fv : fu;
        const q = frac(across * 2), cord = Math.sin(Math.PI * q) ** 0.6;
        const ply = 0.78 + 0.22 * Math.sin(2 * Math.PI * (along * 3.5 + q * 1.2 + hash(bi, bj, 555)));
        // Where a block meets the next, the cords dive under: darker and lower.
        const gap = Math.min(Math.sin(Math.PI * along), 1) ** 0.25;
        const tone = 1 + 0.06 * hash(bi * 2 + Math.floor(across * 2), bj, 557) + 0.04 * mot[i];
        put(i, L, 0.08 + 0.36 * puff * cord * ply * gap + 0.02 * hair[i], (0.5 + 0.5 * cord * ply) * (0.7 + 0.3 * gap) * tone + 0.03 * hair[i],
          0.78 + 0.1 * (1 - cord), (bi + bj) % 2 ? Math.PI / 2 : 0);
      }
    }
    rough = 0.8; sheen = g.sheen ?? 0.25;
  } else if (g.type === "loop" || g.type === "hilo") {
    // Berber loops in straight rows (ribs between the rows). High-low: wherever the pattern has a
    // colour, the loops are cut and stand up as tufts above the loop ground.
    const Cx = cnt.c(BASE.loop, g.density), Cy = Math.round(Cx * 1.15), hilo = g.type === "hilo";
    for (let y = 0; y < n; y++) {
      const gy = ((y + 0.5) / n) * Cy, cj = Math.floor(gy) % Cy, fv = gy - Math.floor(gy);
      for (let x = 0; x < n; x++) {
        const i = y * n + x, gx = ((x + 0.5) / n) * Cx, ci = Math.floor(gx) % Cx, fu = gx - Math.floor(gx);
        const L = unit(cj * Cx + ci, (ci + 0.5) / Cx, (cj + 0.5) / Cy);
        const fleck = hash(ci, cj, 561), tone = 1 + 0.05 * hash(ci, cj, 562) + (fleck > 0.86 ? -0.22 : fleck < -0.9 ? 0.14 : 0);
        if (hilo && L > 0) {
          // A cut tuft: a round cut end with a twist of fibres, standing well above the loops.
          const d = Math.hypot(fu - 0.5, fv - 0.5) / 0.62, t = Math.pow(clamp01(1 - d), 0.6);
          const tw = 0.85 + 0.15 * Math.sin(Math.atan2(fv - 0.5, fu - 0.5) * 3 + d * 9);
          const carve = 0.5 * ((zones[L - 1].puff ?? 0.6) - 0.6);
          put(i, L, 0.42 + 0.3 * puff * t + carve, (0.6 + 0.4 * t * tw) * (1 + 0.05 * hash(ci, cj, 563)), 0.95, null);
          continue;
        }
        const dx = (fu - 0.5) / 0.6, dy = (fv - 0.5) / 0.5, dome = Math.sqrt(clamp01(1 - dx * dx - dy * dy));
        // A loop seen from above: a hump of yarn, the twist showing across it.
        const ply = 0.85 + 0.15 * Math.sin(2 * Math.PI * (fu * 2.2 + fv * 1.3));
        put(i, L, 0.06 + (hilo ? 0.16 : 0.3) * puff * dome * ply + 0.01 * fib[i], (0.45 + 0.55 * dome * ply) * tone, 0.94, Math.PI / 2);
      }
    }
  } else if (g.type === "moss") {
    // Moss: big soft cushions, each covered in tiny sprigs whose tips catch the light; each sprig
    // takes the colour of the pattern under it, so the zones read as different mosses.
    const C = cnt.c(BASE.moss, g.density), S = cnt.c(BASE.pile * 1.3, g.density);
    const mid = fbm(n, Math.max(4, C * 2), 3, 571), fine = fbm(n, Math.min(512, n >> 1), 2, 573);
    for (let y = 0; y < n; y++) {
      const v = (y + 0.5) / n;
      for (let x = 0; x < n; x++) {
        const i = y * n + x, u = (x + 0.5) / n;
        const [d1, d2] = voronoi(u, v, C, 0.45, 575);
        const cushion = Math.pow(clamp01(1 - d1 / 0.85), 0.5) * clamp01((d2 - d1) * 4 + 0.35);
        const [e1, , si, sj, sx, sy] = voronoi(u, v, S, 0.42, 577);
        const L = unit(sj * S + si, sx, sy);
        const sprig = Math.pow(clamp01(1 - e1 / 0.7), 0.7);
        const tone = 1 + 0.12 * hash(si, sj, 579) + 0.06 * mid[i];
        put(i, L, 0.12 + 0.42 * puff * cushion + 0.1 * sprig + 0.03 * mid[i] + 0.01 * fine[i],
          (0.42 + 0.28 * cushion + 0.34 * sprig) * tone, 0.96, null);
      }
    }
    rough = 0.96; sheen = 0;
  }
  return { col, lab, roughA, rough, sheen };
}

function ground(mat, n, cnt, m, zones, cols, full = false, hairCache = null) {
  const g = mat.ground, N = n * n;
  const h = new Float32Array(N), shade = new Float32Array(N), c2 = new Float32Array(N), s2 = new Float32Array(N);
  let rough = 0.88, sheen = g.sheen ?? 0.1, op = null, col = null, roughA = null, metal = 0, grout = null, labA = null, groutA = null;
  let loft = 0, keepSheen = false, fur = null;
  const hairy = HAIRY.has(g.type);
  const centreLabel = (cu, cv) => {
    // Which colour the cell takes: the zone covering its centre, if that zone joins the cells.
    const x = Math.min(n - 1, Math.max(0, Math.floor((((cu % 1) + 1) % 1) * n))), y = Math.min(n - 1, Math.max(0, Math.floor((((cv % 1) + 1) % 1) * n)));
    const i = y * n + x;
    let sum = 0;
    for (let k = 0; k < m.length; k++) sum += m[k][i];
    let best = 0, bv = Math.max(0, 1 - sum);
    for (let k = 0; k < m.length; k++) {
      const v = m[k][i] * (k % 3 === 0 ? 1.4 : 1); // ink lines are thin, so favour them
      if ((CELLULAR.has(zones[k].type) || (hairy && zones[k].type === "print")) && v > bv) { bv = v; best = k + 1; }
    }
    return best;
  };
  const depth = 0.16 * (g.puff ?? 0.5);
  if (g.type === "felt" || g.type === "stone") {
    const felt = g.type === "felt";
    const f = felt ? fbm(n, 192, 3, 11) : fbm(n, 6, 6, 23);
    const grit = fbm(n, felt ? 48 : 128, felt ? 2 : 3, 29);
    for (let i = 0; i < N; i++) {
      const p = felt ? 0.5 + 0.16 * f[i] + 0.05 * grit[i] : 0.5 + 0.22 * f[i] + 0.06 * grit[i];
      h[i] = depth * 2 * p;
      shade[i] = felt ? 0.9 + 0.12 * (p - 0.5) * 2 : 0.86 + 0.12 * (p - 0.5) * 4;
    }
    rough = g.type === "felt" ? 0.96 : 0.92;
    sheen = 0;
  } else if (g.type === "knit") {
    const fuzz = fbm(n, 256, 2, 13);
    const Cx = cnt.knit, Cy = cnt.knitRows;
    for (let y = 0; y < n; y++) {
      const cv = frac(((y + 0.5) * Cy) / n);
      for (let x = 0; x < n; x++) {
        const i = y * n + x, [p, a] = knitStitch(frac(((x + 0.5) * Cx) / n), cv);
        h[i] = 0.06 + 0.3 * (g.puff ?? 0.5) * p + 0.012 * fuzz[i];
        shade[i] = 0.55 + 0.45 * p + 0.03 * fuzz[i];
        c2[i] = Math.cos(2 * a); s2[i] = Math.sin(2 * a);
      }
    }
    rough = 0.9;
    sheen = Math.min(sheen, 0.12);
  } else if (g.type === "tulle" || g.type === "bars" || g.type === "open") {
    // Lace grounds are mostly holes: op carries how much thread covers each pixel.
    op = new Float32Array(N);
    if (g.type !== "open") {
      const tulle = g.type === "tulle";
      const Cx = cnt.c(tulle ? BASE.tulle : BASE.bars, g.density);
      const Cy = 2 * Math.max(1, Math.round((Cx * 2) / Math.sqrt(3) / 2));
      const w = tulle ? 0.13 : 0.2;
      const fuzz = !tulle && sheen < 0.15 ? fbm(n, 256, 2, 19) : null;
      for (let y = 0; y < n; y++) {
        const v = (y + 0.5) / n;
        for (let x = 0; x < n; x++) {
          const i = y * n + x, [t, a] = honeycomb((x + 0.5) / n, v, Cx, Cy, w, tulle ? 0 : 0.32);
          const ply = tulle ? 1 : 0.82 + 0.18 * Math.sin(2 * Math.PI * (((x + 0.5) / n) * Cx * 3 + ((y + 0.5) / n) * Cy * 2));
          h[i] = (tulle ? 0.07 : 0.16) * (0.4 + (g.puff ?? 0.5)) * t * ply + (fuzz ? 0.01 * fuzz[i] : 0);
          shade[i] = 0.7 + 0.3 * t * ply;
          op[i] = clamp01(t * 3);
          c2[i] = Math.cos(2 * a); s2[i] = Math.sin(2 * a);
        }
      }
    }
    rough = sheen < 0.15 ? 0.92 : 0.6;
  } else if (hairy) {
    // Groomed on a model, the map spans the model's whole layout, T tiles of fur across.
    const sc = (mat.scale ?? 1) * (BASE_TILE_CM / Math.max(1, mat.tileCm ?? BASE_TILE_CM)) / (mat.groom ? mat.groom.T : 1);
    labA = new Uint8Array(N);
    const F = { h, shade, c2, s2, lab: labA, tip: new Float32Array(N), gloss: new Uint8Array(N), loft: new Float32Array(N),
      fx: new Float32Array(N), fy: new Float32Array(N), sid: new Float32Array(N), root: new Uint32Array(N), rt: new Float32Array(N), grey: new Uint8Array(N) };
    // Drawing the hairs is most of the bake. A caller that keeps a cache (the fur generator)
    // gets them back when only colours, tips colour or sheen changed: none of those move a hair.
    const hk = hairCache && `${hairCache.key}|${n}|${sc}|${full}|${mat.quick ? 1 : 0}|${JSON.stringify({ ...g, tipColour: 0, sheen: 0 })}|${JSON.stringify(mat.wear || {})}|${JSON.stringify(mat.strokes || null)}|${mat.groom ? mat.groom.key : ""}`;
    const hit = hk && hairCache.store.get(hk);
    let res;
    if (hit) {
      for (const k of Object.keys(F)) F[k].set(hit.F[k]);
      res = hit.res;
    } else {
      res = (g.type === "curly" ? locks : g.pelt ? pelt : strands)(mat, n, sc, centreLabel, zones, F, full);
      if (hk) {
        const copy = {};
        for (const k of Object.keys(F)) copy[k] = F[k].slice();
        hairCache.store.set(hk, { F: copy, res });
        while (hairCache.store.size > (hairCache.max ?? 4)) hairCache.store.delete(hairCache.store.keys().next().value);
      }
    }
    loft = res.len;
    fur = { rt: F.rt, soft: g.soft ?? 0.6, depth: g.pelt ? g.depth ?? 0.5 : 0, pelt: !!res.pelt, loft: F.loft, sid: F.sid, fx: F.fx, fy: F.fy, strands: res.strands, P: res.P, Lt: res.Lt, tipW: res.tipW, crimp: res.crimp || 0 };
    col = new Float32Array(N * 3);
    roughA = new Float32Array(N);
    // Guard hairs are smoother than the underfur, so they catch a brighter, tighter highlight.
    const soft = g.soft ?? 0.6;
    const base = g.roughness != null ? g.roughness : g.type === "shag" ? 0.85 : g.type === "curly" ? 0.8 : 0.66 + 0.14 * soft, tc = hexLin(g.tipColour);
    const greyC = [0.42, 0.41, 0.4], whiteC = [0.82, 0.81, 0.79];
    const glossy = 0.22 * (1 - 0.6 * soft);
    // Fur colours painted on the model (mat.furColour: linear RGB on an S x S grid over the
    // layout): each hair takes the colour painted at its root, in place of the coat colour.
    const FC = mat.furColour || null, pc = new Float32Array(3);
    for (let i = 0; i < N; i++) {
      let c = cols[labA[i]];
      if (FC && labA[i] === 0) {
        const r = F.root[i], u = (r % ROOT_Q + 0.5) / ROOT_Q, v = (Math.floor(r / ROOT_Q) + 0.5) / ROOT_Q;
        const j = (Math.min(FC.S - 1, Math.floor(v * FC.S)) * FC.S + Math.min(FC.S - 1, Math.floor(u * FC.S))) * 3;
        pc[0] = FC.rgb[j]; pc[1] = FC.rgb[j + 1]; pc[2] = FC.rgb[j + 2];
        c = pc;
      }
      const t = F.tip[i];
      if (F.grey[i]) c = F.grey[i] === 1 ? greyC : whiteC;
      for (let k = 0; k < 3; k++) col[i * 3 + k] = c[k] + (tc[k] - c[k]) * t;
      // Shine in streaks, as on real fur: each strand a little smoother or rougher than the next
      // (the same all along it), and the tips rougher than the middle (worn, split ends).
      roughA[i] = (F.gloss[i] ? base - glossy : base) + (res.pelt ? 0.34 * (F.sid[i] - 0.5) + 0.08 * F.rt[i] * F.rt[i] : 0);
    }
    rough = base;
  } else if (g.type === "velvet") {
    // Velvet: pile too short and dense to see, so it is all in the light: a soft sheen, and with
    // Crush, broad swirls where the pile was pressed flat one way or another.
    const crush = g.curl ?? 0.3;
    const big = fbm(n, Math.max(2, Math.round(5 * (g.density ?? 1))), 4, 451), mid = fbm(n, 24, 2, 455);
    const grain = fbm(n, Math.min(512, n >> 1), 1, 453), ang = gradAngle([big], n);
    for (let i = 0; i < N; i++) {
      const v = big[i] * 0.75 + mid[i] * 0.25;
      shade[i] = 0.8 + 0.2 * Math.tanh(1.4 * crush * v) + 0.025 * grain[i];
      h[i] = depth * (0.6 + 0.04 * grain[i] + 0.12 * crush * v);
      c2[i] = Math.cos(2 * ang[i]); s2[i] = Math.sin(2 * ang[i]);
    }
    rough = 0.8;
    sheen = g.sheen ?? 0.6;
    keepSheen = true;
  } else if (RUG_GROUNDS.has(g.type)) {
    const r = rugGround(g, n, cnt, centreLabel, cols, zones, h, shade, c2, s2);
    col = r.col; labA = r.lab; roughA = r.roughA; rough = r.rough; sheen = r.sheen;
  } else if (g.type === "pile" || g.type === "mosaic") {
    const pile = g.type === "pile";
    const C = cnt.c(pile ? BASE.pile : BASE.mosaic, g.density), jit = pile ? 0.38 : 0.22;
    col = new Float32Array(N * 3);
    labA = new Uint8Array(N);
    if (!pile) { roughA = new Float32Array(N); groutA = new Float32Array(N); }
    // Carved pile: each zone's own cut height, kept per pixel so the cut can be bevelled below.
    const carveA = pile ? new Float32Array(N) : null, tA = pile ? new Float32Array(N) : null;
    const cellA = pile ? new Int32Array(N) : null, cellC = pile ? new Float32Array(C * C) : null;
    let carved = false;
    const cache = new Map();
    for (let y = 0; y < n; y++) {
      const v = (y + 0.5) / n;
      for (let x = 0; x < n; x++) {
        const i = y * n + x, u = (x + 0.5) / n;
        const [d1, d2, ci, cj, cx, cy] = voronoi(u, v, C, jit, 31);
        const key = cj * C + ci;
        let lab = cache.get(key);
        if (lab === undefined) { lab = centreLabel(cx, cy); cache.set(key, lab); }
        labA[i] = lab;
        const tone = 1 + (pile ? 0.07 : 0.1) * hash(ci, cj, 41);
        const c = cols[lab];
        if (pile) {
          // A tuft seen from above: a round cut end with a twist of fibres.
          const t = Math.pow(clamp01(1 - d1 / 0.62), 0.6);
          const twist = 0.85 + 0.15 * Math.sin(Math.atan2(v * C - cy * C, u * C - cx * C) * 3 + d1 * 9);
          // A zone's Pile height cuts its tufts shorter or leaves them longer (sculpted carpet).
          // A carver cuts a few millimetres, not half the pile away.
          const carve = lab > 0 ? 0.36 * ((zones[lab - 1].puff ?? 0.6) - 0.6) : 0;
          if (carve) carved = true;
          cellC[key] = carve; cellA[i] = key; tA[i] = t;
          h[i] = 0.18 + 0.3 * (g.puff ?? 0.6) * t;
          shade[i] = (0.55 + 0.45 * t * twist) * tone;
        } else {
          // A tessera: bevelled edges, a slight random tilt, grout between.
          const e = (d2 - d1), gw = 0.07 + 0.08 * (g.puff ?? 0.6) * 0.5;
          const g01 = clamp01((e - gw) / 0.05);
          const tilt = 0.03 * (hash(ci, cj, 51) * (u * C - cx * C) + hash(ci, cj, 52) * (v * C - cy * C));
          h[i] = 0.06 + g01 * (0.3 + 0.12 * Math.sqrt(clamp01(e / 0.3)) + tilt);
          shade[i] = g01 * tone + (1 - g01) * 1;
          roughA[i] = g01 * (0.28 + 0.12 * hash(ci, cj, 53)) + (1 - g01) * 0.95;
          for (let k = 0; k < 3; k++) col[i * 3 + k] = g01 * c[k] + (1 - g01) * GROUT[k];
          groutA[i] = 1 - g01;
          continue;
        }
        col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      }
    }
    if (pile) {
      // A carver works round motifs, not round every small shape: a raised shape under about five
      // knots across (specks, small diamonds, thin lines) stays at the height of the pile round it,
      // or a fine border turns into rows of soft cones instead of tufts. (A grey-scale opening on
      // the knot grid: the lowest within two knots, then the highest of those.) A sunk spot of a
      // knot or two is filled in too; sunk lines are kept: those are the carver's incised outlines.
      if (carved) {
        const R = 2, run = (src, f, horiz) => {
          const dst = new Float32Array(C * C);
          for (let a = 0; a < C; a++) for (let b = 0; b < C; b++) {
            let m = src[horiz ? a * C + b : b * C + a];
            for (let k = -R; k <= R; k++) {
              const bb = (b + k + C) % C, w = src[horiz ? a * C + bb : bb * C + a];
              m = f(m, w);
            }
            dst[horiz ? a * C + b : b * C + a] = m;
          }
          return dst;
        };
        const opened = run(run(run(run(cellC, Math.min, true), Math.min, false), Math.max, true), Math.max, false);
        for (let k = 0; k < C * C; k++) cellC[k] = Math.min(cellC[k], opened[k]);
        const src = cellC.slice(), nb = new Float32Array(8);
        for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {
          const v = src[cj * C + ci];
          let k = 0, down = 0;
          for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
            if (!di && !dj) continue;
            const w = src[((cj + dj + C) % C) * C + (ci + di + C) % C];
            nb[k++] = w; if (w <= v + 0.01) down++;
          }
          nb.sort();
          const med = 0.5 * (nb[3] + nb[4]);
          if (v < med - 0.01 && down < 2) cellC[cj * C + ci] = med;
        }
      }
      // Cut-down pile shows its darker, denser base; long pile catches more light.
      for (let i = 0; i < N; i++) { carveA[i] = cellC[cellA[i]]; shade[i] *= 1 + 0.9 * carveA[i]; }
      // The carver's cut: where one zone's pile is cut lower than its neighbour's, the step is a
      // slope a few millimetres wide (the bevel a carving tool leaves), not a one-tuft cliff, so
      // the raised and sunk parts catch the light as relief. Two box blurs, wrapping (tiles repeat).
      if (carved) {
        const r = Math.max(2, Math.round(n * 0.003)), tmp = new Float32Array(N);
        const blur = (src, dst, horiz) => {
          const w = 2 * r + 1;
          for (let a = 0; a < n; a++) {
            let acc = 0;
            for (let k = -r; k <= r; k++) { const b = ((k % n) + n) % n; acc += horiz ? src[a * n + b] : src[b * n + a]; }
            for (let b = 0; b < n; b++) {
              if (horiz) dst[a * n + b] = acc / w; else dst[b * n + a] = acc / w;
              const out = ((b - r) % n + n) % n, inn = (b + r + 1) % n;
              acc += (horiz ? src[a * n + inn] : src[inn * n + a]) - (horiz ? src[a * n + out] : src[out * n + a]);
            }
          }
        };
        const raw = carveA.slice();
        blur(carveA, tmp, true); blur(tmp, carveA, false); blur(carveA, tmp, true); blur(tmp, carveA, false);
        // Light on the cut: the pile at the foot of a step sits in shadow, the shoulder at its
        // top catches the light, so the carving reads even from straight above.
        for (let i = 0; i < N; i++) {
          const d = carveA[i] - raw[i]; // > 0 just below a step, < 0 just above one
          shade[i] *= d > 0 ? Math.max(0.45, 1 - 2.6 * d) : 1 - 0.9 * d;
        }
      }
      for (let i = 0; i < N; i++) h[i] = Math.max(0.04, h[i] + carveA[i] * (0.7 + 0.3 * tA[i]));
    }
    rough = pile ? 0.96 : 0.35;
    sheen = pile ? 0.05 : 0;
    if (pile && g.silk) {
      // Art silk: smooth, glossy fibres, and the sheen runs along the rug with the lean of the pile.
      rough = 0.42; sheen = g.sheen ?? 0.75; keepSheen = true;
      c2.fill(-1);
      for (let i = 0; i < N; i++) shade[i] = 0.75 + 0.25 * shade[i];
    }
  } else if (g.type === "enamel" || g.type === "glaze") {
    const glaze = g.type === "glaze";
    const bub = fbm(n, 200, 1, 61), crack = glaze ? 26 : 0, tiles = Math.max(1, Math.round(g.tiles ?? 2));
    if (glaze) grout = new Float32Array(N);
    for (let y = 0; y < n; y++) {
      const v = (y + 0.5) / n;
      for (let x = 0; x < n; x++) {
        const i = y * n + x, u = (x + 0.5) / n;
        let s1 = 1 - 0.2 * clamp01((bub[i] - 2.4) * 2);
        h[i] = 0.26;
        if (glaze) {
          // Crackle in the glaze, and grout lines between the ceramic tiles.
          const [d1, d2] = voronoi(u, v, crack, 0.45, 71);
          const c = clamp01(1 - (d2 - d1) / 0.035);
          s1 *= 1 - 0.18 * c;
          h[i] -= 0.015 * c;
          const fu = Math.abs(frac(u * tiles + 0.5) - 0.5) / tiles, fv = Math.abs(frac(v * tiles + 0.5) - 0.5) / tiles;
          const e = Math.min(fu, fv);
          grout[i] = clamp01(1 - (e - 0.004) / 0.003);
          const bevel = clamp01((e - 0.004) / 0.012);
          h[i] = h[i] * (0.4 + 0.6 * Math.sqrt(bevel));
        }
        shade[i] = s1;
      }
    }
    rough = glaze ? 0.07 : 0.05;
    sheen = 0;
  } else if (g.type === "metal") {
    // Brushed metal: fine scratches running across the tile.
    const brush = fbm(n, 6, 3, 81);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
      const sc = 0.5 + 0.5 * Math.sin(2 * Math.PI * (v * 700 + 3 * brush[i])) * Math.sin(2 * Math.PI * (v * 230 + u * 2));
      h[i] = 0.05 + 0.004 * sc;
      shade[i] = 0.88 + 0.12 * sc;
      c2[i] = 1;
    }
    rough = 0.36 - 0.18 * sheen;
    metal = 1;
  } else if (g.type === "leather" || g.type === "wood") {
    const leather = g.type === "leather";
    const warp = leather ? null : fbm(n, 4, 4, 91), fine = leather ? null : fbm(n, 64, 2, 92);
    const K = cnt.c(leather ? BASE.leather : BASE.wood, g.density);
    const depth2 = 0.16 * (g.puff ?? 0.5);
    for (let y = 0; y < n; y++) {
      const v = (y + 0.5) / n;
      for (let x = 0; x < n; x++) {
        const i = y * n + x, u = (x + 0.5) / n;
        if (leather) {
          // Pebble grain: soft cells with creases between, and the odd pore.
          const [d1, d2, ci, cj] = voronoi(u, v, K, 0.45, 101);
          const pb = Math.pow(clamp01((d2 - d1) * 2.2), 0.45);
          const pore = clamp01(1 - d1 / 0.09) * (hash(ci, cj, 103) > 0.6 ? 1 : 0);
          h[i] = depth2 * (0.6 * pb - 0.25 * pore);
          shade[i] = 0.8 + 0.2 * pb - 0.1 * pore;
        } else {
          // Wood: growth rings across the tile, bent by a slow warp, with fine fibres.
          const ph = v * K + warp[i] * 1.6 + 0.15 * Math.sin(2 * Math.PI * u * 2);
          const ring = frac(ph), late = clamp01((ring - 0.72) / 0.2) * clamp01((1 - ring) / 0.06);
          const fib = 0.5 + 0.5 * Math.sin(2 * Math.PI * (ph * 18 + fine[i] * 0.6));
          h[i] = depth2 * (0.5 - 0.35 * late + 0.06 * fib);
          shade[i] = 0.74 + 0.2 * (1 - late) + 0.06 * fib;
          c2[i] = 1;
        }
      }
    }
    rough = leather ? 0.55 : 0.62 - 0.4 * sheen;
    if (leather) sheen = Math.min(sheen, 0.15);
  } else if (g.type === "smooth") {
    shade.fill(1);
    rough = 0.6;
    sheen = 0;
  } else {
    const T = g.type === "aida" ? cnt.cross : g.type === "twill" ? cnt.c(BASE.twill, g.density)
      : g.type === "tweed" ? cnt.c(BASE.tweed, g.density) : cnt.linen;
    const fuzz = g.type === "tweed" ? fbm(n, 320, 2, 17) : null;
    const fine = g.type === "aida" ? cnt.cross * 4 : 0;
    // Real yarn is uneven: each thread has its own thickness and tone, swells into slubs along
    // its length, and has loose fibres on top. Linen shows this most.
    const TT = fine || T, slubAmp = g.type === "linen" ? 1 : g.type === "twill" ? 0.45 : 0.7;
    const fib = fbm(n, Math.min(512, n >> 1), 2, 91);
    for (let y = 0; y < n; y++) {
      const v = (y + 0.5) / n;
      for (let x = 0; x < n; x++) {
        const u = (x + 0.5) / n, i = y * n + x;
        let p, vert;
        if (g.type === "aida") {
          const au = frac(u * T), av = frac(v * T);
          const [w, vv] = weave(u * fine, v * fine, false);
          // Blocks of threads with real holes at their corners, where the needle goes through.
          const blk = (Math.sin(Math.PI * au) * Math.sin(Math.PI * av)) ** 0.35;
          p = blk * (0.85 + 0.15 * w);
          vert = vv;
        } else {
          [p, vert] = weave(u * T, v * T, g.type !== "linen");
        }
        const idx = Math.floor((vert ? u : v) * TT), along = (vert ? v : u) * TT;
        const cells = Math.max(2, Math.round(TT / 5)), s = (along / TT) * cells, s0 = Math.floor(s), st = s - s0, sm = st * st * (3 - 2 * st);
        const slub = hash(idx, s0 % cells, 41) * (1 - sm) + hash(idx, (s0 + 1) % cells, 41) * sm;
        const thick = 1 + slubAmp * (0.1 * hash(idx, 0, 37) + 0.16 * slub);
        p *= thick;
        h[i] = depth * p + 0.008 * fib[i];
        shade[i] = (0.86 + 0.14 * p) * (1 + slubAmp * (0.045 * hash(idx, 0, 53) + 0.025 * slub)) + 0.018 * fib[i];
        if (g.type === "aida") shade[i] *= 0.72 + 0.28 * Math.min(1, p * 3);
        if (fuzz) {
          // Tweed: flecks of lighter and darker wool, and a hairy surface.
          const fleck = hash(Math.floor(u * T), Math.floor(v * T), 77);
          h[i] += 0.02 * fuzz[i];
          shade[i] = (0.78 + 0.18 * p) * (0.9 + 0.14 * fleck * Math.abs(fleck)) + 0.035 * fuzz[i];
        }
        c2[i] = vert ? -1 : 1; // doubled thread angle: vertical is 180 degrees
      }
    }
    if (g.type === "twill") rough = 0.55;
    if (g.type === "tweed") { rough = 0.93; sheen = 0; }
  }
  return { h, shade, c2, s2, rough, sheen, op, col, roughA, metal, grout, lab: labA, groutMask: groutA || grout, loft, keepSheen, fur };
}

// ---- Bake ------------------------------------------------------------------------

function claimCells(m, zones, type, Cx, Cy, n) {
  const cx = (x) => Math.floor(((x + 0.5) * Cx) / n), cy = (y) => Math.floor(((y + 0.5) * Cy) / n);
  const Z = m.length, L1 = Z + 1;
  const sums = new Float32Array(L1 * Cx * Cy);
  for (let y = 0; y < n; y++) {
    const r = cy(y) * Cx;
    for (let x = 0; x < n; x++) {
      const i = y * n + x, c = (r + cx(x)) * L1;
      let cover = 0;
      for (let k = 0; k < Z; k++) {
        const a = m[k][i];
        cover += a;
        sums[c + k + 1] += k % 3 === 0 ? a * 1.8 : a; // lines are thin, so favour them in mixed cells
      }
      sums[c] += Math.max(0, 1 - cover);
    }
  }
  let label = new Uint8Array(Cx * Cy);
  for (let c = 0; c < Cx * Cy; c++) {
    let best = 0;
    for (let k = 1; k < L1; k++) if (sums[c * L1 + k] > sums[c * L1 + best]) best = k;
    label[c] = best;
  }
  // Tidy up: a lone cell that matches none of its eight neighbours, while the four beside it
  // agree on one label, takes that label. This removes specks and fills pinholes, but keeps
  // one-cell-wide lines, straight or diagonal, because a line cell always touches another.
  const tidy = new Uint8Array(label);
  for (let y = 0; y < Cy; y++) for (let x = 0; x < Cx; x++) {
    const c = y * Cx + x, L = label[c];
    const nb = [label[y * Cx + ((x + 1) % Cx)], label[y * Cx + ((x - 1 + Cx) % Cx)],
      label[((y + 1) % Cy) * Cx + x], label[((y - 1 + Cy) % Cy) * Cx + x]];
    const diag = [label[((y + 1) % Cy) * Cx + ((x + 1) % Cx)], label[((y + 1) % Cy) * Cx + ((x - 1 + Cx) % Cx)],
      label[((y - 1 + Cy) % Cy) * Cx + ((x + 1) % Cx)], label[((y - 1 + Cy) % Cy) * Cx + ((x - 1 + Cx) % Cx)]];
    if (nb.includes(L) || diag.includes(L)) continue; // diagonal lines touch only at corners
    if (nb.every((v) => v === nb[0])) tidy[c] = nb[0];
  }
  label = tidy;
  for (let y = 0; y < n; y++) {
    const r = cy(y) * Cx;
    for (let x = 0; x < n; x++) {
      const i = y * n + x, L = label[r + cx(x)];
      const owner = L > 0 && zones[L - 1].type === type ? L - 1 : -1;
      for (let k = 0; k < Z; k++) {
        if (owner >= 0) m[k][i] = k === owner ? 1 : 0;
        else if (zones[k].type === type) m[k][i] = 0;
      }
    }
  }
}

// Fuzz: soft patches of tone plus loose fibres lying on the surface, which break up the
// too-perfect look of a baked cloth. On by default for fabrics, off for hard surfaces.
const FABRIC = new Set(["linen", "aida", "twill", "knit", "tweed", "tulle", "bars", "pile", "felt", "soumak", "hooked", "jute", "loop", "hilo"]);
// Rug constructions start without them: at rug size loose lint reads as stray hairs on the design.
const RUG_PILES = new Set(["pile", "soumak", "hooked", "jute", "loop", "hilo"]);
export const fuzzOf = (mat) => mat.wear?.fuzz ?? (RUG_PILES.has(mat.ground.type) ? 0 : FABRIC.has(mat.ground.type) ? 0.5 : 0);

// Loose fibres: short, slightly curved hairs scattered over the tile (wrapping at the edges).
// Lengths are fractions of the tile, so a preview and an export get the same fibres.
function fibres(n, amount, tileCm, seed) {
  const out = new Float32Array(n * n);
  const count = Math.round(amount * 9000 * Math.min(4, (tileCm / BASE_TILE_CM) ** 2));
  // A fibre is a few millimetres long whatever the tile's size, so on a big tile it is shorter
  // in the texture (never under about a pixel and a half).
  const px = (n / 1024) * Math.min(1, BASE_TILE_CM / Math.max(1, tileCm)), rnd = (a, b) => (hash(a, b, seed) + 1) / 2;
  for (let f = 0; f < count; f++) {
    let x = rnd(f, 1) * n, y = rnd(f, 2) * n, a = rnd(f, 3) * Math.PI * 2;
    const len = Math.max((1.5 * n) / 1024, (5 + 16 * rnd(f, 4) ** 2) * px), bend = (rnd(f, 5) - 0.5) * 0.25 / px, str = 0.35 + 0.65 * rnd(f, 6);
    const steps = Math.ceil(len * 2);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, v = str * Math.sin(Math.PI * t) ** 0.5;
      // Bilinear splat: the fibre is about a pixel wide in the preview, thinner in exports.
      const fx = Math.floor(x), fy = Math.floor(y), tx = x - fx, ty = y - fy;
      const x0 = ((fx % n) + n) % n, x1 = (x0 + 1) % n, y0 = ((fy % n) + n) % n, y1 = (y0 + 1) % n;
      out[y0 * n + x0] += v * (1 - tx) * (1 - ty); out[y0 * n + x1] += v * tx * (1 - ty);
      out[y1 * n + x0] += v * (1 - tx) * ty; out[y1 * n + x1] += v * tx * ty;
      x += Math.cos(a) * 0.5; y += Math.sin(a) * 0.5; a += bend * 0.5;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, out[i]);
  return out;
}

// Stitch types whose edges fray. Grid stitches (cross, knit) and hard surfaces do not.
const FRAYS = new Set(["satin", "wool", "tatami", "couched", "felt", "lacecloth"]);

// masks: one RGBA colour mask per colour set (R ink, G fill A, B fill B of that set; alpha of the
// first is the trim or patch body). A single mask is set 1 only, as before.
export function bake(masks, n, palette, mat, opt = {}) {
  if (!Array.isArray(masks)) masks = [masks];
  const mask = masks[0];
  const N = n * n, cnt = counts(mat), Z = masks.length * 3;
  const cols = [];
  for (let k = 0; k <= Z; k++) cols.push(hexRGB(palette[k] ?? palette[k === 0 ? 0 : 1 + ((k - 1) % 3)]));
  const zones = [];
  const m = [];
  for (let k = 0; k < Z; k++) {
    const src = masks[Math.floor(k / 3)], c = k % 3;
    let z = zoneOf(mat, k);
    const a = new Float32Array(N);
    let any = false;
    if (z.type !== "none") for (let i = 0; i < N; i++) { const v = src[i * 4 + c]; if (v) { a[i] = v / 255; any = true; } }
    // An extra set with nothing drawn in a zone costs nothing and adds no metal or carving.
    if (k >= 3 && !any) z = { ...z, type: "none" };
    zones.push(z);
    m.push(a);
  }

  // Cross-stitch and knit colourwork: give each stitch cell to whichever zone covers most of it.
  const C = cnt.cross;
  if (zones.some((z) => z.type === "cross")) claimCells(m, zones, "cross", C, C, n);
  if (zones.some((z) => z.type === "knit")) claimCells(m, zones, "knit", cnt.knit, cnt.knitRows, n);

  const wear = { dirt: 0, fade: 0, fray: 0, pilling: 0, tarnish: 0, variation: 0, seed: 1, ...(mat.wear || {}) };
  const seed = (wear.seed | 0) * 101;
  const damage = new Float32Array(N);
  if (wear.fray > 0) {
    const rag = fbm(n, 96, 3, seed + 1), holes = fbm(n, 220, 2, seed + 2);
    for (let k = 0; k < Z; k++) {
      if (!FRAYS.has(zones[k].type)) continue;
      const e = blur(m[k], n, 2.5 / 2048), mk = m[k];
      for (let i = 0; i < N; i++) {
        if (e[i] < 0.002) continue;
        // Edges: the noise moves the cut-off, so outlines turn ragged. Inside: sparse broken stitches.
        const edge = clamp01((e[i] - 0.5 + 0.2 * wear.fray * rag[i]) * 6 + 0.5);
        const hole = clamp01((holes[i] - (3.3 - 1.7 * wear.fray)) * 2);
        const v = Math.min(mk[i], edge) * (1 - 0.85 * hole);
        damage[i] = Math.max(damage[i], mk[i] - v);
        mk[i] = v;
      }
    }
  }

  const brush = mat.strokes?.length ? brushField(mat.strokes, n) : null;
  // Cellular grounds depend on the pattern, so only plain cloth and surfaces are cached.
  let gr = CELLULAR.has(mat.ground.type) ? ground(mat, n, cnt, m, zones, cols, !!opt.full, opt.hairCache || null)
    : groundCache(`${n}:${JSON.stringify(mat.ground)}:${mat.scale ?? 1}:${mat.tileCm ?? BASE_TILE_CM}`, n, () => ground(mat, n, cnt, m, zones, cols));
  // Carving needs room to go down, so lift the ground when anything is incised (on a copy).
  if (zones.some((z) => z.type === "incised")) { gr = { ...gr, h: Float32Array.from(gr.h, (v) => v + 0.3) }; }
  const H = new Float32Array(N), A = new Float32Array(N * 3), R = new Float32Array(N), M = new Float32Array(N);
  const S = new Float32Array(N), D2c = new Float32Array(N), D2s = new Float32Array(N), W = new Float32Array(N);
  const OP = new Float32Array(N);
  // For recolouring in the engine: how much of each zone ends up in every pixel (a ColorMask
  // that matches the stitches, not just the flat pattern), and the flat palette colour there.
  const WZ = Array.from({ length: Z }, () => new Float32Array(N)), P = new Float32Array(N * 3);
  let zk = -1;
  const add = (i, w, h, col, shade, rough, metal, sheen, ang, op = 1) => {
    H[i] += w * h;
    P[i * 3] += w * col[0]; P[i * 3 + 1] += w * col[1]; P[i * 3 + 2] += w * col[2];
    if (zk >= 0) WZ[zk][i] += w;
    OP[i] += w * op;
    A[i * 3] += w * col[0] * shade; A[i * 3 + 1] += w * col[1] * shade; A[i * 3 + 2] += w * col[2] * shade;
    R[i] += w * rough; M[i] += w * metal; S[i] += w * sheen; W[i] += w;
    if (ang !== null) { D2c[i] += w * Math.cos(2 * ang); D2s[i] += w * Math.sin(2 * ang); }
  };

  for (let k = 0; k < Z; k++) {
    zk = k;
    const z = zones[k], mk = m[k], col = cols[k + 1];
    const puff = z.puff ?? 0.6, sheen = z.sheen ?? 0.7, dens = z.density ?? 1;
    // Thread is never glossy like paint: even full sheen keeps it fairly rough.
    const silkRough = 0.78 - 0.3 * sheen;
    if (z.type === "none") continue;
    if (CELLULAR.has(z.type) || (z.type === "print" && HAIRY.has(mat.ground.type))) continue; // coloured by the ground's tufts or tiles
    if (z.type === "satin" || z.type === "wool" || z.type === "couched" || z.type === "wire") {
      let theta = smoothAngle(gradAngle([blur(mk, n, 4 / 2048), blur(mk, n, 14 / 2048)], n), n, 2.5 / 2048, mk);
      // Satin and wool threads run along theta; couched gold runs across it.
      if (brush) theta = steer(theta, brush, z.type === "couched" ? -Math.PI / 2 : 0);
      const dome = blur(mk, n, 3 / 2048);
      if (z.type === "wire") {
        // Metal wire (cloisonné) or a flush inlay: polished, with a fine brushed highlight along it.
        for (let i = 0; i < N; i++) {
          if (mk[i] < 0.002) continue;
          const d = Math.sqrt(clamp01(dome[i] * 1.6));
          add(i, mk[i], (gr.h[i] + 0.22) * (1 - puff) + (0.34 + 0.3 * d) * puff + 0.02 * d, col, 0.9 + 0.1 * d,
            0.2 - 0.12 * sheen, 1, sheen, theta[i] + Math.PI / 2);
        }
      } else if (z.type === "wool") {
        // Crewel wool: fewer, fatter, rounder strands with a hairy, matte surface.
        const sat = orientedStripes(theta, n, Math.PI / 2, cnt.c(BASE.wool, dens), (q) => Math.abs(Math.sin(Math.PI * q)) ** 0.9, mk);
        const fuzz = fbm(n, 384, 2, 61 + k);
        for (let i = 0; i < N; i++) {
          if (mk[i] < 0.002) continue;
          const d = Math.sqrt(clamp01(dome[i] * 1.6));
          add(i, mk[i], 0.3 + 0.45 * puff * d + 0.2 * sat[i] + 0.025 * fuzz[i], col, 0.66 + 0.34 * sat[i] + 0.04 * fuzz[i],
            0.9, 0, sheen, theta[i]);
        }
      } else if (z.type === "satin") {
        const K = cnt.c(BASE.satin, dens);
        const sat = orientedStripes(theta, n, Math.PI / 2, K, ridge, mk);
        // Ply: the twisted strands of each thread show as fine slanted lines across it. Only
        // where the map has the pixels for it; below that it would just shimmer.
        const pa = plyAmp(n, K * 1.4);
        const ply = pa > 0 ? orientedStripes(theta, n, Math.PI / 2 + 0.7, Math.round(K * 1.4), (q) => Math.sin(2 * Math.PI * q), mk) : null;
        const tone = fbm(n, Math.min(n >> 2, Math.round(K / 3)), 2, 131 + k);
        for (let i = 0; i < N; i++) {
          if (mk[i] < 0.002) continue;
          const d = Math.sqrt(clamp01(dome[i] * 1.6)), tw = ply ? pa * ply[i] * sat[i] : 0;
          add(i, mk[i], 0.28 + 0.4 * puff * d + 0.14 * sat[i] + 0.025 * tw + 0.012 * tone[i], col,
            (0.74 + 0.26 * sat[i]) * (1 + 0.06 * tw + 0.035 * tone[i]), silkRough, 0, sheen, theta[i]);
        }
      } else {
        const K = cnt.c(BASE.couched, dens);
        const laid = orientedStripes(theta, n, 0, K, ridge, mk);
        const tie = orientedStripes(theta, n, Math.PI / 2, Math.max(2, Math.round(K / 7)), bar, mk);
        for (let i = 0; i < N; i++) {
          if (mk[i] < 0.002) continue;
          const d = Math.sqrt(clamp01(dome[i] * 1.6)), t = tie[i] * laid[i];
          add(i, mk[i], 0.3 + 0.35 * puff * d + 0.2 * laid[i] - 0.1 * t, col, (0.72 + 0.28 * laid[i]) * (1 - 0.6 * t),
            0.22 + 0.5 * t, 1 - t, sheen * (1 - t), t > 0.5 ? theta[i] : theta[i] + Math.PI / 2);
        }
      }
    } else if (z.type === "tatami") {
      const K = cnt.c(BASE.tatami, dens), K2 = Math.max(2, Math.round(K * 0.16));
      const a = ((z.angle ?? 45) * Math.PI) / 180;
      // Rows step across the threads; the row counts are multiples of 7 so the 3/7 stagger of the
      // stitch ends wraps cleanly.
      const ax = 7 * Math.round((K * Math.sin(a)) / 7), ay = 7 * Math.round((K * Math.cos(a)) / 7);
      const bx = Math.round(K2 * Math.cos(a)), by = Math.round(-K2 * Math.sin(a));
      const ang = Math.atan2(by, bx);
      const dome = blur(mk, n, 2 / 2048);
      // Tone drifts from thread to thread, and each thread shows its twisted ply.
      const tone = fbm(n, Math.min(n >> 2, Math.round(K / 2)), 2, 151 + k), pa = plyAmp(n, K * 1.3);
      for (let y = 0; y < n; y++) {
        const v = (y + 0.5) / n;
        for (let x = 0; x < n; x++) {
          const i = y * n + x;
          if (mk[i] < 0.002) continue;
          const u = (x + 0.5) / n;
          const across = ax * u + ay * v, along = bx * u + by * v;
          const row = Math.floor(across), stagger = ((((row * 3) % 7) + 7) % 7) / 7;
          const brk = Math.abs(frac(along + stagger) - 0.5) * 2;
          const t = ridge(across) * (0.75 + 0.25 * clamp01(brk * 3));
          const tw = pa * t * Math.sin(2 * Math.PI * (across + 5 * along));
          const d = Math.sqrt(clamp01(dome[i] * 1.4));
          add(i, mk[i], 0.26 + 0.2 * puff * d + 0.16 * t + 0.02 * tw + 0.012 * tone[i], col,
            (0.78 + 0.22 * t) * (1 + 0.06 * tw + 0.04 * tone[i]), silkRough, 0, sheen, ang);
        }
      }
    } else if (z.type === "knit") {
      const Cx = cnt.knit, Cy = cnt.knitRows, fuzz = fbm(n, 256, 2, 71 + k);
      for (let y = 0; y < n; y++) {
        const cv = frac(((y + 0.5) * Cy) / n);
        for (let x = 0; x < n; x++) {
          const i = y * n + x;
          if (mk[i] < 0.5) continue;
          const [q, a] = knitStitch(frac(((x + 0.5) * Cx) / n), cv);
          add(i, mk[i], 0.06 + 0.3 * puff * q + 0.012 * fuzz[i], col, 0.55 + 0.45 * q + 0.03 * fuzz[i], 0.9, 0, Math.min(sheen, 0.12), a);
        }
      }
    } else if (z.type === "cross") {
      const cfz = fbm(n, Math.min(512, n >> 1), 2, 241 + k); // loose fibres on the thread
      for (let y = 0; y < n; y++) {
        const cv = frac(((y + 0.5) * C) / n);
        for (let x = 0; x < n; x++) {
          const i = y * n + x;
          if (mk[i] < 0.5) continue;
          const cu0 = frac(((x + 0.5) * C) / n);
          // Hand-sewn: every cell's X is a little different in tension (leg width), lie, and tone.
          const ci = Math.floor(((x + 0.5) * C) / n) % C, cj = Math.floor(((y + 0.5) * C) / n) % C;
          const ha = hash(ci, cj, 211), hb = hash(ci, cj, 223), hc = hash(ci, cj, 227);
          const cu = cu0 + 0.035 * ha, cvv = cv + 0.035 * hb;
          const wa = 0.2 * (1 + 0.16 * hb), wb = 0.2 * (1 + 0.16 * hc);
          const da = Math.abs(cu - cvv) / Math.SQRT2, db = Math.abs(cu + cvv - 1) / Math.SQRT2;
          const ra = Math.sqrt(clamp01(1 - (da / wa) ** 2)), rb = Math.sqrt(clamp01(1 - (db / wb) ** 2));
          const twa = 0.82 + 0.18 * Math.sin(2 * Math.PI * (5 * (cu + cvv) + 14 * da + ha));
          const twb = 0.82 + 0.18 * Math.sin(2 * Math.PI * (5 * (cu - cvv) + 14 * db + hb));
          const top = rb >= ra * 0.92; // the second leg lies over the first
          const prof = top ? rb * twb : ra * twa;
          const on = clamp01(Math.max(ra, rb) * 3);
          if (on <= 0) continue;
          add(i, on, 0.25 + 0.5 * puff * (prof + (top ? 0.15 : 0)) * (1 + 0.1 * hc) + 0.015 * cfz[i], col,
            (0.72 + 0.28 * prof) * (1 + 0.07 * ha + 0.035 * cfz[i]), silkRough, 0, sheen, (top ? -Math.PI / 4 : Math.PI / 4) + 0.06 * hc);
        }
      }
    } else if (z.type === "felt") {
      const plate = blur(mk, n, 5 / 2048), fib = fbm(n, 96, 3, 41 + k);
      for (let i = 0; i < N; i++) {
        if (mk[i] < 0.002) continue;
        add(i, mk[i], 0.18 + 0.3 * puff * clamp01(plate[i] * 2) + 0.03 * fib[i], col, 0.9 + 0.06 * fib[i], 0.96, 0, 0, null);
      }
    } else if (z.type === "enamel" || z.type === "glaze") {
      const dome = blur(mk, n, 3 / 2048), bub = fbm(n, 220, 1, 77 + k);
      for (let i = 0; i < N; i++) {
        if (mk[i] < 0.002) continue;
        const d = Math.sqrt(clamp01(dome[i] * 1.4));
        // Glass pools thinner and darker at the edges of each cell.
        const s1 = (0.8 + 0.2 * d) * (1 - 0.22 * clamp01((bub[i] - 2.4) * 2)) * (z.type === "glaze" ? gr.shade[i] : 1);
        add(i, mk[i], 0.26 + 0.08 * puff * d, col, s1, z.type === "glaze" ? 0.07 : 0.05, 0, 0, null);
      }
    } else if (z.type === "embossed" || z.type === "incised") {
      const up = z.type === "embossed";
      const dome = blur(mk, n, (up ? 4 : 1.6) / 2048);
      for (let i = 0; i < N; i++) {
        if (mk[i] < 0.002) continue;
        const d = clamp01(dome[i]), edge = clamp01(4 * d * (1 - d));
        // Raised tooling darkens at its edges (antiquing); cut lines darken inside.
        const hh = up ? gr.h[i] + 0.04 + 0.35 * puff * d : gr.h[i] - 0.28 * puff * d;
        const s1 = up ? gr.shade[i] * (1 - 0.35 * edge) * (1 + 0.04 * d) : gr.shade[i] * (1 - 0.45 * d);
        add(i, mk[i], hh, col, s1, gr.rough * (up ? 0.88 : 1), gr.metal, gr.sheen, null);
        D2c[i] += mk[i] * gr.c2[i];
      }
    } else if (z.type === "lacecloth") {
      // Cloth stitch: a fine, loose plain weave you can see light through between the threads.
      const T = cnt.c(BASE.lacecloth, dens), dome = blur(mk, n, 3 / 2048);
      for (let y = 0; y < n; y++) {
        const v = (y + 0.5) / n;
        for (let x = 0; x < n; x++) {
          const i = y * n + x;
          if (mk[i] < 0.002) continue;
          const [q, vert] = weave(((x + 0.5) / n) * T, v * T, false);
          const d = Math.sqrt(clamp01(dome[i] * 1.6));
          add(i, mk[i], 0.12 + 0.2 * puff * d + 0.1 * q, col, 0.78 + 0.22 * q, 0.7 - 0.3 * sheen, 0, sheen,
            vert ? Math.PI / 2 : 0, clamp01((q - 0.1) * 4));
        }
      }
    } else if (z.type === "raised") {
      const b1 = blur(mk, n, 1.3 / 1024), b2 = blur(mk, n, 4.6 / 1024);
      for (let i = 0; i < N; i++) {
        if (mk[i] < 0.002) continue;
        add(i, mk[i], gr.h[i] + 0.05 + 0.85 * puff * (0.7 * b1[i] + 0.3 * b2[i]), col, gr.shade[i], gr.rough * 0.95, 0, 0, null);
      }
    } else if (z.type === "print") {
      for (let i = 0; i < N; i++) {
        if (mk[i] < 0.002) continue;
        add(i, mk[i], gr.h[i], col, gr.shade[i] * 0.96, Math.min(0.95, gr.rough + 0.04), 0, gr.sheen * (gr.keepSheen ? 1 : 0.5), null, gr.op ? gr.op[i] : 1);
        D2c[i] += mk[i] * gr.c2[i];
      }
    }
  }

  zk = -1;
  // Ground fills whatever the zones leave uncovered.
  const gcol = cols[0], tmp = new Float32Array(3);
  for (let i = 0; i < N; i++) {
    const w = Math.max(0, 1 - W[i]);
    if (w <= 0) continue;
    const c = gr.col ? (tmp[0] = gr.col[i * 3], tmp[1] = gr.col[i * 3 + 1], tmp[2] = gr.col[i * 3 + 2], tmp) : gcol;
    zk = gr.lab && gr.lab[i] > 0 ? gr.lab[i] - 1 : -1;
    add(i, w, gr.h[i], c, gr.shade[i], gr.roughA ? gr.roughA[i] : gr.rough, gr.metal, gr.sheen, null, gr.op ? gr.op[i] : 1);
    D2c[i] += w * gr.c2[i];
    D2s[i] += w * gr.s2[i];
  }

  if (gr.grout) {
    // Grout between ceramic tiles sits over everything.
    for (let i = 0; i < N; i++) {
      const gt = gr.grout[i];
      if (gt <= 0) continue;
      H[i] = H[i] * (1 - gt) + 0.04 * gt;
      for (let c = 0; c < 3; c++) { A[i * 3 + c] = A[i * 3 + c] * (1 - gt) + GROUT[c] * gt; P[i * 3 + c] = P[i * 3 + c] * (1 - gt) + GROUT[c] * gt; }
      R[i] = R[i] * (1 - gt) + 0.95 * gt; M[i] *= 1 - gt; S[i] *= 1 - gt;
    }
  }

  if (wear.pilling > 0) {
    const pills = fbm(n, 300, 1, seed + 3), t = 2.7 - 1.3 * wear.pilling;
    for (let i = 0; i < N; i++) {
      const b = clamp01((pills[i] - t) * 2.5);
      if (b <= 0) continue;
      const grey = (A[i * 3] + A[i * 3 + 1] + A[i * 3 + 2]) / 3 * 1.08 + 0.03;
      H[i] += 0.07 * b;
      for (let c = 0; c < 3; c++) A[i * 3 + c] = A[i * 3 + c] * (1 - 0.3 * b) + 0.3 * b * grey;
      R[i] = R[i] * (1 - b) + 0.95 * b;
      S[i] *= 1 - b;
      damage[i] = Math.max(damage[i], b);
    }
  }

  let cut = false;
  for (let i = 0; i < N; i++) {
    const body = mask[i * 4 + 3] / 255;
    if (body < 1) { H[i] *= body; OP[i] *= body; }
    if (OP[i] < 0.98) cut = true;
  }

  const furry = !!gr.fur;
  // A groomed (or seamless) fur is one map over the whole model with T tiles of fur across it, so
  // its hairs are T times smaller in the map than on a tile: every size below that is a fraction of
  // the map (blurs, the normals' strength) is scaled with it, or the normals come out T times too
  // steep and the softening T times too wide, and the light no longer matches the colour.
  const gs = mat.groom ? 1 / Math.max(1, mat.groom.T || 1) : 1;
  if (furry) {
    // Fur is softer than the strands drawn one pixel at a time: real hairs are finer than a pixel
    // and light scatters between them, so neighbouring hairs blend a little.
    const sig = (0.9 / 1024) * gs;
    for (let c = 0; c < 3; c++) {
      const ch = new Float32Array(N);
      for (let i = 0; i < N; i++) ch[i] = A[i * 3 + c];
      const b = blur(ch, n, sig);
      const kb = (gr.fur.pelt ? 0.15 : 0.45) + 0.3 * gr.fur.soft;   // a pelt's hairs are drawn anti-aliased already
      for (let i = 0; i < N; i++) A[i * 3 + c] = (1 - kb) * A[i * 3 + c] + kb * b[i];
    }
  }

  // Slow dye variation, so large areas of one colour do not look printed.
  const jitter = fbm(n, 8, 3, 3 + seed);
  const jitter2 = fbm(n, 48, 2, 5 + seed);
  const amp1 = (0.06 + 0.09 * wear.variation) * (gr.fur && gr.fur.pelt ? 0.3 : 1), amp2 = 0.035 + 0.035 * wear.variation;
  const grime = wear.dirt > 0 || wear.tarnish > 0 ? fbm(n, 5, 4, seed + 4) : null;
  const sun = wear.fade > 0 ? fbm(n, 4, 3, seed + 5) : null;
  const dirtMask = wear.dirt > 0 ? new Float32Array(N) : null, fadeMask = wear.fade > 0 ? new Float32Array(N) : null;

  // Fuzz: loose fibres sit on top (a touch raised, matte, lighter where they catch the light),
  // and soft patches at two scales vary tone and roughness, so no area looks machine-even.
  const fz = fuzzOf(mat);
  const hair = fz > 0 ? fibres(n, fz, mat.tileCm ?? BASE_TILE_CM, 307 + seed) : null;
  const mot1 = fz > 0 ? fbm(n, 6, 4, 311 + seed) : null, mot2 = fz > 0 ? fbm(n, 28, 3, 313 + seed) : null;
  if (hair) {
    for (let i = 0; i < N; i++) {
      const hv = hair[i] * (1 - M[i]) * Math.min(1, OP[i] * 2);
      H[i] += 0.025 * hv;
      R[i] = R[i] * (1 - hv) + 0.95 * hv + fz * 0.05 * mot1[i] * (1 - M[i]);
      S[i] *= 1 - 0.8 * hv;
      hair[i] = hv;
    }
  }

  // Normals from the wrapped height gradient. Stored with y pointing down the image,
  // which is the DirectX convention.
  let k = ((opt.strength ?? 1) * n) / 64;
  // Fur: the light follows the coat more than each hair's edge, so the normals come from a
  // softened height and are gentler; otherwise every hair edge is a crease and the fur looks like straw.
  let Hn = H, hlock = null;
  if (furry) {
    const sf = gr.fur.soft;
    const hb = blur(H, n, ((1.6 + 2 * sf) / 1024) * gs);
    Hn = new Float32Array(N);
    const kh = (gr.fur.pelt ? 0.55 : 0.35) * (1 - 0.6 * sf);
    // Each hair's height is written whole pixels at a time, so its edges are stairs; a slight
    // blur (under a pixel) takes the stairs out of the hair detail before it becomes normals.
    const hs = sf > 0 ? blur(H, n, (0.45 + 0.6 * sf) / n) : H;
    // Depth: the locks' own relief, from the height blurred to about a lock's width.
    const dp = gr.fur.depth || 0, hl = hlock = dp > 0 ? blur(H, n, Math.max(3 / n, (gr.fur.Lt || 0.05) * 0.2)) : null;
    for (let i = 0; i < N; i++) Hn[i] = kh * hs[i] + (1 - kh) * hb[i] + (hl ? 2.5 * dp * hl[i] : 0);
    k *= 0.6 * (1 - 0.35 * sf) * gs;
  }
  const nrm = new Uint8ClampedArray(N * 4), alb = new Uint8ClampedArray(N * 4);
  const dir = new Uint8ClampedArray(N * 4), orm = new Uint8ClampedArray(N * 4);
  const pic = opt.pic || null;
  const ao1 = blur(H, n, (5 / 2048) * (furry ? gs : 1)), ao2 = blur(H, n, (18 / 2048) * (furry ? gs : 1));
  const ao = new Float32Array(N);
  let hmax = 1e-6;
  for (let i = 0; i < N; i++) if (H[i] > hmax) hmax = H[i];
  for (let y = 0; y < n; y++) {
    const up = ((y - 1 + n) % n) * n, dn = ((y + 1) % n) * n, row = y * n;
    for (let x = 0; x < n; x++) {
      const i = row + x, p = i * 4;
      const gx = (Hn[row + ((x + 1) % n)] - Hn[row + ((x - 1 + n) % n)]) / 2;
      const gy = (Hn[dn + x] - Hn[up + x]) / 2;
      const nx = -gx * k, ny = -gy * k, len = Math.sqrt(nx * nx + ny * ny + 1 * 1);
      nrm[p] = ((nx / len) * 0.5 + 0.5) * 255 + 0.5;
      nrm[p + 1] = ((ny / len) * 0.5 + 0.5) * 255 + 0.5;
      nrm[p + 2] = ((1 / len) * 0.5 + 0.5) * 255 + 0.5;
      nrm[p + 3] = 255;
      const j = 1 + amp1 * jitter[i] + amp2 * jitter2[i];
      let r = A[i * 3] * j, g = A[i * 3 + 1] * j, b = A[i * 3 + 2] * j;
      if (pic && pic[p + 3]) {
        // A plate picture keeps its own colours: the material's light and shade, laid on them.
        const q = pic[p + 3] / 255, lp = 0.3 * P[i * 3] + 0.59 * P[i * 3 + 1] + 0.11 * P[i * 3 + 2];
        const sh = Math.min(1.6, (0.3 * r + 0.59 * g + 0.11 * b) / Math.max(lp, 0.04));
        r += (pic[p] / 255 * sh - r) * q; g += (pic[p + 1] / 255 * sh - g) * q; b += (pic[p + 2] / 255 * sh - b) * q;
      }
      if (hair) {
        const mo = 1 + fz * (0.11 * mot1[i] + 0.06 * mot2[i]), q = 0.55 * hair[i];
        r *= mo; g *= mo; b *= mo;
        // A fibre is the same dye but scatters more light, so it reads paler and softer.
        r += (r * 1.3 + 0.06 - r) * q; g += (g * 1.3 + 0.06 - g) * q; b += (b * 1.3 + 0.06 - b) * q;
      }
      const cav = clamp01((ao2[i] - H[i]) * 5 + (ao1[i] - H[i]) * 3);
      if (wear.tarnish > 0 && M[i] > 0.01) {
        // Tarnish: metal darkens and browns, most in the recesses, and loses its polish.
        const t = clamp01(wear.tarnish * (1.6 * cav + 0.7 + 0.3 * grime[i])) * M[i];
        r = r * (1 - 0.62 * t) + 0.1 * t; g = g * (1 - 0.66 * t) + 0.085 * t; b = b * (1 - 0.72 * t) + 0.06 * t;
        R[i] += 0.45 * t; M[i] -= 0.55 * t;
      }
      if (fadeMask) {
        // Fade: colour drains and lightens, more on raised areas that catch the light.
        const f = clamp01(wear.fade * (0.7 + 0.3 * sun[i]) * (0.55 + 0.45 * H[i] / hmax));
        const l = 0.3 * r + 0.59 * g + 0.11 * b, q = 0.65 * f;
        r += (l * 1.12 + 0.06 - r) * q; g += (l * 1.12 + 0.06 - g) * q; b += (l * 1.12 + 0.06 - b) * q;
        fadeMask[i] = f;
      }
      if (dirtMask) {
        // Dirt: settles in the grooves and in broad smudges, darkening and dulling.
        const d = clamp01(wear.dirt * (2.2 * cav + 0.4 + 0.3 * grime[i]));
        r = r * (1 - 0.6 * d) + 0.24 * 0.32 * d; g = g * (1 - 0.6 * d) + 0.2 * 0.32 * d; b = b * (1 - 0.6 * d) + 0.15 * 0.32 * d;
        R[i] += 0.3 * d * (1 - R[i]); M[i] *= 1 - 0.6 * d; S[i] *= 1 - 0.7 * d;
        dirtMask[i] = d;
      }
      alb[p] = clamp01(r) * 255 + 0.5;
      alb[p + 1] = clamp01(g) * 255 + 0.5;
      alb[p + 2] = clamp01(b) * 255 + 0.5;
      alb[p + 3] = clamp01(OP[i]) * 255 + 0.5;
      const dl = Math.sqrt(D2c[i] * D2c[i] + D2s[i] * D2s[i]) + 1e-6;
      dir[p] = (D2c[i] / dl) * 127.5 + 127.5;
      dir[p + 1] = (D2s[i] / dl) * 127.5 + 127.5;
      dir[p + 2] = clamp01(S[i] * Math.min(1, dl * 1.5)) * 255 + 0.5;
      dir[p + 3] = 255;
      ao[i] = Math.min(1, Math.max(furry ? 0.68 + 0.2 * gr.fur.soft - 0.3 * gr.fur.depth : 0.5, 1 - 1.5 * Math.max(0, ao1[i] - H[i]) - 0.8 * Math.max(0, ao2[i] - H[i]) - (hlock ? 1.5 * gr.fur.depth * Math.max(0, hlock[i] - H[i]) : 0)));
      orm[p] = ao[i] * 255 + 0.5;
      orm[p + 1] = clamp01(R[i]) * 255 + 0.5;
      orm[p + 2] = clamp01(M[i]) * 255 + 0.5;
      orm[p + 3] = 255;
    }
  }
  if (opt.grads) {
    // Colour gradients (gradients.js): each pixel takes its colour's gradient at its place. A tuft,
    // tile or strand goes by the colour it was given; anything else by the zone covering it.
    const Zs = m.length, L = gr.lab;
    applyGrads(alb, n, palette, opt.grads.grads, opt.grads.decal, L ? (i) => L[i]
      : (i) => { let best = 0, bv = 0.5; for (let k = 0; k < Zs; k++) if (m[k][i] > bv) { bv = m[k][i]; best = k + 1; } return best; });
  }
  if (opt.real) {
    // A rug made as a rug: abrash, knot shading and age on the colour; wear, corrosion and the
    // lean of the pile on the surface. See rugreal.js.
    const { real, geom, kpsi, tileCm } = opt.real, grid = knotGrid(n, geom, kpsi, tileCm), Zs = m.length;
    realColour(alb, n, geom, grid, real, (i) => { let best = 0, bv = 0.5; for (let k = 0; k < Zs; k++) if (m[k][i] > bv) { bv = m[k][i]; best = k + 1; } return best; });
    realSurface({ alb, H, nrm, dir, orm }, n, geom, real);
  }
  const out = { n, alb, nrm, dir, orm, cut, hasMetal: zones.some((z) => z.type === "couched" || z.type === "wire") || mat.ground.type === "metal", counts: { cross: C, satin: cnt.satin, linen: cnt.linen } };
  out.seam = Math.max(seamRatio(alb, n), seamRatio(nrm, n));
  // The surface height (0..1) for the 3D preview's 3D threads, which stacks thin layers to stand
  // the pile, its carving and the fringe up off the model. Not exported.
  const rlf = new Uint8ClampedArray(N * 4);
  for (let i = 0; i < N; i++) { const v = clamp01(H[i] / hmax) * 255 + 0.5; rlf[i * 4] = rlf[i * 4 + 1] = rlf[i * 4 + 2] = v; rlf[i * 4 + 3] = 255; }
  out.relief = rlf;
  if (gr.loft > 0) {
    // Fur: how high the strands stand at each pixel (their top, across the whole strand), for the
    // 3D preview, which stacks shells to give the fur real depth, and for engine fur shaders.
    const lf = new Uint8ClampedArray(N * 4), fl = gr.fur.loft;
    for (let i = 0; i < N; i++) { lf[i * 4] = lf[i * 4 + 1] = lf[i * 4 + 2] = clamp01(fl[i]) * 255 + 0.5; lf[i * 4 + 3] = 255; }
    out.loft = lf;
    out.furLen = gr.loft;
    out.furCrimp = gr.fur.crimp; // crimp waves along a lock (curly locks), for the edge strands
    // For the 3D preview: R the strand top, G a random number per strand, so painted density can
    // thin the coat a strand at a time.
    // B the way the hair lies (angle over a full turn), for the edge strands that break the outline.
    const fv = new Uint8ClampedArray(N * 4), sd = gr.fur.sid, ffx = gr.fur.fx, ffy = gr.fur.fy;
    for (let i = 0; i < N; i++) {
      fv[i * 4] = lf[i * 4]; fv[i * 4 + 1] = clamp01(sd[i]) * 255 + 0.5;
      fv[i * 4 + 2] = (Math.atan2(ffy[i], ffx[i]) / (2 * Math.PI) + 0.5) * 255 + 0.5; fv[i * 4 + 3] = 255;
    }
    out.furView = fv;
    // furMaps: the fur's own maps (flow, anisotropy, strand ID, root) without the rest of a full bake.
    if (opt.full || opt.furMaps) {
      // Flow: the way the hair lies, R = x (right) and G = y (down the texture), 0.5 = none.
      const fw = new Uint8ClampedArray(N * 4);
      for (let i = 0; i < N; i++) {
        fw[i * 4] = (0.5 + 0.5 * gr.fur.fx[i]) * 255 + 0.5; fw[i * 4 + 1] = (0.5 + 0.5 * gr.fur.fy[i]) * 255 + 0.5;
        fw[i * 4 + 2] = 128; fw[i * 4 + 3] = 255;
      }
      out.flow = fw;
      // Anisotropy angle (Painter: 0..1 is a full turn from the U axis, V up). A hair's highlight
      // is the same either way along it, so it is kept to half a turn.
      const an = new Uint8ClampedArray(N * 4);
      for (let i = 0; i < N; i++) {
        let a = Math.atan2(-gr.fur.fy[i], gr.fur.fx[i]);
        if (a < 0) a += Math.PI;
        an[i * 4] = (a / (2 * Math.PI)) * 255 + 0.5; an[i * 4 + 3] = 255;
      }
      out.aniso = an;
      if (gr.fur.pelt) {
        // Strand ID (a random grey per strand) and Root (dark at the root, white at the tip), as
        // hair-card textures carry them: masks for colour variation and root-to-tip changes.
        const one = (f) => { const g = new Uint8ClampedArray(N * 4); for (let i = 0; i < N; i++) { g[i * 4] = clamp01(f(i)) * 255 + 0.5; g[i * 4 + 3] = 255; } return g; };
        out.strandId = one((i) => gr.fur.sid[i]);
        out.rootMap = one((i) => gr.fur.rt[i]);
      }
      const st = gr.fur.strands;
      if (st) {
        // Strands for real hair: per strand, 8 points (u, v, height, in tiles), then root colour
        // r, g, b (display 0..1), tip mix, radius (tiles), guard flag. Colours are filled in here.
        const P = gr.fur.P, inR = P * 3 + 4, outR = P * 3 + 6, cnt = st.length / inR, fs = new Float32Array(cnt * outR);
        for (let k = 0; k < cnt; k++) {
          const a = k * inR, b = k * outR, c = cols[st[a + P * 3] | 0], tone = st[a + P * 3 + 3];
          for (let j = 0; j < P * 3; j++) fs[b + j] = st[a + j];
          fs[b + P * 3] = clamp01(c[0] * tone); fs[b + P * 3 + 1] = clamp01(c[1] * tone); fs[b + P * 3 + 2] = clamp01(c[2] * tone);
          fs[b + P * 3 + 3] = mat.ground.tip ?? 0; fs[b + P * 3 + 4] = st[a + P * 3 + 1]; fs[b + P * 3 + 5] = st[a + P * 3 + 2];
        }
        out.strands = fs;
        out.strandInfo = { points: P, stride: outR, count: cnt, length: gr.fur.Lt, tipWidth: gr.fur.tipW, tipColour: mat.ground.tipColour || "#f2eee4", type: mat.ground.type };
      }
    }
  }
  if (opt.full) {
    const gray = (f) => {
      const g = new Uint8ClampedArray(N * 4);
      for (let i = 0; i < N; i++) { const v = clamp01(f(i)) * 255 + 0.5; g[i * 4] = g[i * 4 + 1] = g[i * 4 + 2] = v; g[i * 4 + 3] = 255; }
      return g;
    };
    out.height = gray((i) => H[i] / hmax);
    out.rough = gray((i) => R[i]);
    out.ao = gray((i) => ao[i]);
    if (out.hasMetal) out.metal = gray((i) => M[i]);
    if (cut) out.opacity = gray((i) => OP[i]);
    // Recolour pair: ColorMask (R ink, G fill A, B fill B, rest ground) and Shade, the final
    // brightness relative to the flat palette colour, stored halved so 0.5 means unchanged.
    const cm = new Uint8ClampedArray(N * 4), sh = new Uint8ClampedArray(N * 4);
    for (let i = 0; i < N; i++) {
      cm[i * 4] = WZ[0][i] * 255 + 0.5; cm[i * 4 + 1] = WZ[1][i] * 255 + 0.5; cm[i * 4 + 2] = WZ[2][i] * 255 + 0.5;
      // Alpha: opacity for cut-out materials (lace); otherwise 1 minus grout coverage.
      cm[i * 4 + 3] = (cut || !gr.groutMask ? clamp01(OP[i]) : 1 - gr.groutMask[i]) * 255 + 0.5;
      const lp = 0.2126 * P[i * 3] + 0.7152 * P[i * 3 + 1] + 0.0722 * P[i * 3 + 2];
      const lf = (0.2126 * alb[i * 4] + 0.7152 * alb[i * 4 + 1] + 0.0722 * alb[i * 4 + 2]) / 255;
      const v = clamp01(lf / Math.max(lp, 0.02) / 2) * 255 + 0.5;
      sh[i * 4] = sh[i * 4 + 1] = sh[i * 4 + 2] = v; sh[i * 4 + 3] = 255;
    }
    out.colormask = cm;
    // Extra colour sets: ColorMask2 (R ink 2, G fill A 2, B fill B 2), ColorMask3 likewise.
    for (let s = 1; s < masks.length; s++) {
      const c2 = new Uint8ClampedArray(N * 4);
      for (let i = 0; i < N; i++) {
        c2[i * 4] = WZ[s * 3][i] * 255 + 0.5; c2[i * 4 + 1] = WZ[s * 3 + 1][i] * 255 + 0.5; c2[i * 4 + 2] = WZ[s * 3 + 2][i] * 255 + 0.5;
        c2[i * 4 + 3] = 255;
      }
      out["colormask" + (s + 1)] = c2;
    }
    out.shade = sh;
    if (dirtMask || fadeMask || wear.fray > 0 || wear.pilling > 0) {
      // Wear mask: R dirt, G fade, B damage (fraying and pilling), for blending wear in the engine.
      const w = new Uint8ClampedArray(N * 4);
      for (let i = 0; i < N; i++) {
        w[i * 4] = (dirtMask ? dirtMask[i] : 0) * 255 + 0.5;
        w[i * 4 + 1] = (fadeMask ? fadeMask[i] : 0) * 255 + 0.5;
        w[i * 4 + 2] = clamp01(damage[i]) * 255 + 0.5;
        w[i * 4 + 3] = 255;
      }
      out.wear = w;
    }
    if (wear.variation > 0) {
      // Variation: a soft, seamless mask meant to be tiled at a different scale from the main
      // texture in the engine (for example 0.23x), to break up the repeat.
      const v = fbm(n, 3, 5, seed + 6);
      out.variation = gray((i) => 0.5 + 0.22 * v[i]);
    }
  }
  return out;
}

// Change across the wrap (last column to first, last row to first) compared with the
// 98th percentile of the change between every pair of neighbouring columns and rows.
// A woven or gridded ground can put a thread boundary right on the edge, which is fine;
// a real seam is larger than almost every interior step, so it scores above 1.
export function seamRatio(px, n) {
  const col = new Float32Array(n), row = new Float32Array(n);
  for (let y = 0; y < n; y += 2) {
    for (let x = 0; x < n; x++) {
      const x1 = (x + 1) % n;
      const a = (y * n + x) * 4, b = (y * n + x1) * 4, c = (x * n + y) * 4, d = (x1 * n + y) * 4;
      for (let k = 0; k < 3; k++) {
        col[x] += Math.abs(px[a + k] - px[b + k]);
        row[x] += Math.abs(px[c + k] - px[d + k]);
      }
    }
  }
  const p98 = (arr) => { const s = Array.from(arr.subarray(0, n - 1)).sort((p, q) => p - q); return s[Math.floor(s.length * 0.98)] + 1e-6; };
  return Math.max(col[n - 1] / p98(col), row[n - 1] / p98(row));
}
