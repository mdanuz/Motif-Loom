# Motif Loom

Seamless game textures from the plates of Flinders Petrie's *Decorative Patterns of the Ancient World*.
Needs Python 3 with NumPy and Pillow. The app itself runs in any modern browser.

## Run

Double-click **MotifLoom.exe** (in the folder above `motif-loom`, also on the Desktop as "Motif Loom").
It starts the Studio and opens http://127.0.0.1:8765 in your browser; launched again, it just opens the
browser. Keep its window open while you work; close it to stop. It needs no Python install: the exe
carries its own, and reads the app and your data from `motif-loom/` beside it, so keep the two together.

To rebuild the exe after changing `serve.py`, `import_art.py` or `vectrace.py` (changes to `app/` need no
rebuild): `..\.build\venv\Scripts\python.exe tools\build_exe.py`. **Start Motif Loom.bat** is a fallback
that runs the exe, or plain Python if the exe is missing.

## The Studio at a glance

**Search** (Ctrl+K) finds any setting by name: what to make, views, 3D models, layouts, palettes,
Randomize styles, material presets and actions, plus library patterns by name or family. Arrows
and Enter pick one. **?** (the key, or the button on the canvas) lists every shortcut. The sun and
moon button switches between the two looks of the designing room: **Dye house** (undyed-wool
paper, indigo ink, madder red; the default) and **Night loom** (indigo-black with saffron); the 3D
backdrop follows it.
A short welcome card shows on the first visit (and again from Search, "Show the welcome card").

- **Top bar.** What you are making: **Tile**, **Patch**, **Trim**, **Round rug** or **Rectangle rug** (one at a time;
  only the chosen one's settings show under Layout). Then Undo and Redo (Ctrl+Z, Ctrl+Y),
  **Randomize** with its style menu beside it, **Keep**, and **Export**, which opens the export
  dialog (size, normal format, batch export and trim sheets).
- **Pattern book** on the left, in four tabs: **Patterns** (seamless tiles), **Motifs**, **Borders**
  and **Mine** (your imports). The ribbons under the tabs are its chapters: Carpets, World
  ornament, Geometry, Nature, Textiles, and Seasons and places (All shows every family). Each
  family folds open; long ones show 48 at a time. Search looks through every tab at once.
- **Job card** at the top of the right panel: what you are making, its real width (the same
  setting as Tile size under Material), and for a rug the knots per square inch with the knot
  count, the pile, the edge and how many yarns. It starts folded, showing only the size; click it
  to open (remembered in this browser).
- **Yarn rail** under the canvas: the colours in use as skeins, by colour set. Click one to mix a
  new colour; drag one onto a rug to dye the part under the pointer.
- **On the loom.** In the Flat view a rug sits on its loom, beams at the warp ends. Hovering shows
  which part is under the pointer (field, medallion, corners or a border); click to pick that
  layer, and drag the edge of a border, the medallion or the corners to resize it. Borders that
  meet move together.
- **Made by hand** (Material tab, on rugs): what makes a rug read as woven rather than
  printed, each a switch or slider so you can see what it does (`app/rugreal.js`). **Knot grid**:
  the design snapped to one colour per knot at the job card's knots per square inch, with
  **colour bleed** where knots take a neighbour's colour. **Abrash**: dye lots a shade apart, in
  bands along the rug. **Knot shading**: every knot a hair lighter or darker. **Hand-made shape**:
  sides not quite straight, one end wider, borders that wander, the fringe knotted in bundles of
  uneven length, wrapped side cords. **Age**: faded tips, pile worn low where people walk until
  the cotton foundation shows, and dark dyes worn lowest. **Pile direction**: lighter from one
  end, deeper from the other, the sheen along the length. In 3D the rug is about 1.5 cm thick
  with a rounded, bound edge (the binding rolled over and under, in the edge colour), and its
  outline follows the hand-made shape, so the model's edge is the drawn edge. **Threads: Flat / 3D**
  (bottom right in 3D): Flat paints the pile on the surface, as a game shows it. 3D is modelled
  yarn (`app/fringe3d.js`): the fringe is twisted cotton, seven ends to a tassel, tied in real
  overhand knots and lying loose on the floor; the edge is wrapped in wool; and on cut pile every
  knot is a tuft of its own (as many as the rug's knot count), about 6 mm tall. They cast true
  shadows, in daylight from a large window. The pile looks pale from one end and deep from the
  other as the rug turns, with faint brushed sweeps and footsteps, and the view sharpens a moment
  after it stops moving. Scroll zooms towards the pointer, right-drag slides the view and a double-click centres
  it. Preview only; the exported maps are the same either way. Also in 3D: a **floor** with a
  soft contact shadow (the **Floor** menu at the bottom right picks it: 20 wood, stone and tile
  floors and 15 marble, onyx and travertine looks, all CC0 photo scans from Poly Haven and
  ambientCG listed in `app/floors/CREDITS.txt`, at real size against the rug, and **Tile size**
  scales the planks and tiles from 40% to 250%), **ripples** and **curled corners**. **Another
  weaver** keeps the settings and changes the hand (dye lots, shape, wear). All of it shows in
  Flat, Lit and 3D and goes into exports. Colour > All palettes has a
  **Natural dyes** group (madder, indigo, weld, walnut, cochineal, undyed wool).
- **Canvas.** The bar above it switches **Flat**, **Lit** and **3D**; **Maps** shows the ID mask,
  height and normal maps one at a time; **?** lists the mouse and key shortcuts. Repeats, tile
  edges and the seam check sit bottom left; in 3D the model and backdrop sit bottom right.
- **Right panel**, in three tabs: **Design**, **Colour** and **Material**. Design goes from the
  whole piece to one layer, and its usual view fits one screen:
  1. **The piece**, as one line beside its title (for example *Rectangle rug 3:5 · 182 × 109 cm ·
     fringe*, *Patch Oval · 30 cm*, *Trim edge Scallops · 4 repeats*). Click it to open its
     settings: a patch's shape, size and border, a trim's edge, repeats and heading, or a rug's
     **Shape** (proportions, rug size, braided, mirror) and **Edge**. It starts folded and stays
     as you leave it.
  2. On a rug, **New from carpet style…** opens a pop-up over the canvas with the **Standard
     round/rectangle rug** and every carpet style in compact rows (name, four colours, a small
     picture), grouped by tradition.
  3. **Layers**: compact rows with a picture, a chip of the layer's colour set (its Ink, Fill A
     and Fill B), its name and what it is (Pattern, Motif, Border; Field, Centre, Ring, Medallion,
     Corners or Border on a rug), with move, hide and remove. On a rug, **Add border**
     (rectangle) or **Add ring** (round) sits beside **Add layer**.
  4. **Layer**, the selected layer only, in three tabs (the last one used is remembered):
     **Place** (its role on a rug and the role's own settings, such as a centre's size or a
     border's edges, repeats and mitre; for a motif the **Repeat** button showing the current
     layout, which opens all the layouts in a pop-up, then **Density**, **Scale**, **Rotate** and
     position; for a pattern or border its repeats and offsets), **Look** (a generated pattern's
     **Pattern shape**, line weight and colour, flip, swap fills, colour set, gradient and finish)
     and **Extras** (scrollwork, symmetry cleanup and the plate's colours; a dot on the tab
     shows one is on).
  Pop-ups close with Escape, their ✕ or a click outside, and only one is open at a time. Ctrl+K
  finds **Choose a repeat…**, **New from carpet style…** and **Layer: Place / Look / Extras**. A
  braided rug ignores the layers, so it shows neither Layers nor Layer. Colour shows your recent
  palettes, with every palette grouped under **All palettes**. Material shows the presets and the
  stitch for each colour; stitch and tile size, wear and stitch direction fold away, and the thread
  counts sit in the note's tooltip, shown as text only when stitches are too fine to export.

Or from a terminal in `motif-loom`:

```bash
python -I serve.py
```

Only one copy runs at a time; a second one says so and exits. Exports land in `exports/<name>/`,
and **Export texture set** also downloads the whole set as `<name>.zip`.

## Version history

`H:\Pattern Maker` is a git repository. It keeps the code, the app and `data/` (review decisions,
imports, presets). `exports/`, `MotifLoom.exe` and `.build/` are left out: re-export or rebuild them.

## Rebuild the library

```bash
python -I build_library.py --scans "<folder of 39205_NNNN.jpg>"
python -I cells.py
```

Library thumbnails are drawn by the server from each motif's `data/motifs/<id>.json` when
`data/svg/<id>.svg` is missing, so the SVG copies are not needed. `python -I tools/slim_thumbs.py`
moves the ones it can draw into `data/_svg_unused/` (about 190 MB) and keeps picture thumbnails;
delete that folder once the library looks right.

Re-running keeps the decisions stored in `data/review.json`. Candidate IDs depend on detection order,
so if you change detection settings, re-check earlier approvals.

Motifs are found on a quarter-size copy of each plate but traced from the full-size scan, with the edge
set between the paper and ink levels, so fine lines keep their drawn width and close lines (spiral
turns, hatching) stay apart. The scans are enlarged from a smaller original, so outlines are smoothed
along their length to remove the wobble (less on geometric plates, to keep corners). Settings, as
environment variables:

| Variable | Default | Effect |
|---|---|---|
| `ML_LEAN` | 0.3 | 0 = edge half-way between paper and ink, 1 = the plate's overall threshold. Higher is bolder |
| `ML_SMOOTH` | 4 | Outline smoothing. Lower follows the scan more closely, wobble included |
| `ML_DETAIL` | 0.4 | Curve simplification. Lower gives rounder curves and bigger files |
| `ML_FINE` | 4 | Tracing resolution: 4 = full scan, 2 = half |
| `ML_GROW` | 13 | How far past the detected ink hairlines are kept |

## Files

| Path | Purpose |
|---|---|
| `build_library.py` | Removes paper, detects motifs, finds band repeats, measures symmetry |
| `vectrace.py` | Field-to-vector contour tracing |
| `cells.py` | Hand-rebuilt geometric repeats, tracing of the generated patterns, and the seed approval list |
| `gen_patterns.py` | Code-generated tilings, procedural repeats, Voronoi cells and medallions |
| `gen_seasons.py` | American holidays, seasons and regions: motifs, tossed and set patterns, borders, quilt blocks, knit charts |
| `serve.py` | Local server, review storage, export writer |
| `app/engine.js` | Layouts, periodic drawing, relief maps, seam test |
| `app/app.js` | Studio and Review interface |
| `app/material.js` | Material bake: stitches, cloth, lace, wear, recolour maps (runs in a worker) |
| `app/viewer3d.js` | Lit and 3D preview |
| `import_art.py` | Traces imported artwork |
| `ingest_books.py`, `publish_books.py`, `publish_rug_pieces.py` | Pattern books and Chinese rug pieces to library (see Pattern books) |
| `tools/` | Importers for Blender, Unreal, Substance Painter and Unity |

## Export set

| Map | Contents |
|---|---|
| `T_<name>_BaseColor.png` | Final colours |
| `T_<name>_ColorMask.png` | R = ink, G = fill A, B = fill B, for tinting in a shader |
| `T_<name>_Height.png` | 8-bit relief |
| `T_<name>_Normal.png` | Tangent-space normal, DirectX or OpenGL |
| `<name>_project.json` | The settings that made the tile |

## Round rugs

Most round rugs are designed in the round: a medallion in the centre, an open field round it,
and borders in rings (a wide main border between narrow guard stripes). **Round rug** (top bar)
makes one. Like a patch it is a single decal, transparent outside the circle, so it does
not tile and the seam check is skipped. Switching it on keeps your layers as the field and adds
a flower medallion and three rings to start from.

**Standard round rug** (Design > **New from carpet style…**) starts the rug again from that standard
layout whenever a design has got muddled: your field pattern and colours stay, the medallion and
the three rings are put back, and the rug's own settings (size, edge, braid) return to their
defaults. Undo brings back what you had.

Each layer then has a role (Layer > **Place** > **On the rug**):
- **Field**: drawn as usual, a pattern running straight across (as on a rug cut from broadloom).
- **Centre**: one copy of the motif in the middle; **Size**, **Rotate**, and **Behind it** for a
  disc of colour under it. A tile pattern is cut to a disc.
- **Ring**: the motif bent round between **Inner edge** and **Outer edge** (shares of the rug's
  radius), repeating a whole number of times round (**Repeats round**, Auto fits the motif's
  shape), so the ring always closes. **Behind it** fills the ring first. A ring from the middle
  (inner edge 0) bends a tile pattern into a radiating field. **Add ring** (on the Layers
  heading) adds one inside the innermost.

**Edge**: **Binding** (a band of colour), **Serging** (yarn wrapped round and round the edge) or
**Fringe** (warp ends lying out from the binding), with width, colour and fringe length.
**Braided** instead coils one three-strand braid out from the middle, as in a braided rag rug,
in bands of colour from Ground, Fill A and Fill B with Ink in the creases; **Coils**, **Coils per
colour** and **Colour order** set it.

In 3D, the **Rug** model shows the whole design once across the rug, with the fringe lying
flat. Exports add an Opacity map, as for patches.

## Rectangular rugs

Most carpets are laid out the same way: an open field, a medallion in the middle, a quarter of
a medallion in each corner of the field, and borders running round it. **Rectangle rug** (top
bar) makes one, long way left to right, in **Proportions** 4:5, 2:3, 3:5, 1:2 or a 1:3 runner.
Switching to it keeps your layers as the field and adds a medallion, matching corners and three
borders (or adds the corners to a round-rug design you already have).
**Standard rectangle rug** (in the same pop-up) does the same as for a round rug: field kept, medallion, corners and
three mitred borders put back, at 3:5 with fringed ends.

The roles (Layer > **Place** > **On the rug**):
- **Field**, as for a round rug.
- **Medallion**: as a round rug's Centre, plus **Stretch** to draw it out along the length into
  an oval.
- **Corners**: the motif centred on each corner of the field, inside the innermost border,
  mirrored so the four match and cut to the field so a quarter shows. **Size**, **Rotate** and
  **Behind it**.
- **Border**: a band round the rug between **Inner edge** and **Outer edge** (shares of the way
  out from the middle across the short side). It repeats a whole number of times along each
  side (**Repeats along**: Auto fits each side, or set the long side's count), and turns each
  corner on a **Mitre** (the pattern meets itself on the diagonal) or round **Corner blocks**
  (one repeat, mirrored into each corner). **Add border** (on the Layers heading) adds one
  inside the innermost.

**Edge** is as for a round rug, except that **Fringe** runs along the two short ends only, as the
warp ends of a woven rug do, and can be longer. Braiding is for round rugs only. The rug lies
across the square texture, transparent round it, so the export is still a square set with an
Opacity map (a 3:5 rug at 1024 px fills 984 × 590 of it). In 3D the **Rug** model becomes a
rectangular rug of the same proportions, with the fringe lying flat beyond each end.

## Showroom

The **Showroom** tab shows your rugs like a modern web showcase: they float, folded over unseen
arms, on a seamless backdrop that follows the light or dark theme, with only their soft shadows below, and
the controls sit on frosted glass. Behind it a huge warehouse fades into the distance: aisles of
racking running away on both sides, holding the stock in the designs on the rack and in natural
dyes, softly out of focus so the rack stands out. Rectangle rugs lie rolled and folded on the left,
with long rolls on blue cantilever racks; round rugs, in flat piles or rolled, fill their own aisles
on the right, each section under its hanging sign. Pallets at the row ends hold pyramids of rolls
and bazaar heaps of flat rugs, and swing-arm racks stand fanned open in the side aisles. A round rug hangs
on the rack with its design upright, as drawn. The front rug shows three quarters of its length, with the rest
folded up behind; **Show full length** lets it down. A round rug always hangs whole, as folded a
circle reads as broken. Turning to the next rug swings the front one
aside like a page, rolling itself up as it goes into an upright tube beside the others already
turned; going back, it unrolls as it swings to the front. Turned rugs fade back a little so the
front rug holds the eye. **Hang flat** (or O) lets the turned rugs hang flat instead, and **Roll
them up** rolls them again; the choice is remembered.

- **Fill it**: **Add to showroom** in the Studio (or **Add my rug** in the Showroom) hangs the rug you
  are working on. **Add more** hangs the same rug in other dyes, or any of the ready-made carpet
  types, or six types at once. Up to 12 rugs; they stay on the rack when you close the app, in this
  browser only.
- **Browse**: scroll, the Left and Right arrow keys, the round buttons, a click to either side of the
  rug, or the small pictures. Home and End go to the first and last.
- **Look closer**: Ctrl + scroll or double-click to go close, drag to look round, right-drag to move.
  Down arrow lets the rugs down to their full length, Up arrow folds them again. Full length stays
  on as you turn from rug to rug, and the next time you open the Showroom.
- **Randomize** (or R) gives the front rug a new design, as Randomize does in the Studio (the
  style and Keep ticks there count), and weaves it in its place; **Undo new design** brings the last
  one back. Your rug in the Studio is not touched.
- **Edit in Studio** opens the front rug's design (Undo brings back what you had). **Take down**
  removes it, and **Put it back** undoes that. **Save picture** saves the view as a PNG.

A rug on the rack is a copy: later changes in the Studio do not reach it, so add it again.

## Scrollwork

Any motif layer can be joined into Chinese-style scrollwork (Layer > **Extras**). It follows
Owen Jones's account of how Chinese floral ornament is composed (*Examples of Chinese
Ornament*, 1867): the layout fixes the principal flowers on a symmetrical lattice; a continuous
stem then unites them; leaves spring from the stem; side branches carry buds into the larger
spaces; and curls and dots fill what is left until the tint is even.

- **Branches**: how many neighbours each flower's stem reaches (2 runs chains, 3 or 4 a net).
- **Wave**: how far each stem swings; **Stem weight**, **Leaves**, **Leaf size**, **Buds**.
- **Fill**: how far the curls and dots go into the gaps, from open to dense.
- **Variation**: another arrangement of the same parts.
- Leaves and buds take Fill A or Fill B (or Ink); stems, curls and dots take the line colour.

It is worked out on the tile's own wrap-around, so the result is always seamless. Give the
flowers room: a smaller Scale and a lower Density leave space for the stems.

## Pattern books

Three 19th-century pattern books are traced into the library, each pattern under its style
(Egyptian, Greek, Moresque, Indian, Celtic, Chinese and so on):

- *The Grammar of Ornament*, Owen Jones, 1856: the colour plates, every chapter.
- *Nature in Ornament*, Lewis F. Day, 1892: the line blocks of borders, roundels and diapers.
- *Examples of Chinese Ornament*, Owen Jones, 1867.

```bash
python -I ingest_books.py --src "<book.pdf or folder of page images>" --out "<work>/<book>"
python -I publish_books.py --work "<work>"
```

`ingest_books.py` needs PyMuPDF (`pip install pymupdf scipy`). It renders each page at its scan's
own resolution, splits the plate into its swatches along the paper gutters, and finds each
swatch's repeat: a seamless pattern (both ways), a border (one way) or a single motif. Where a
swatch repeats, the median of all its copies is traced, which cancels print grain, engraved
hatching and hand wobble. Colours are reduced to ground, ink and two fills, and the in-between
colours that blur along every edge are given back to the colours either side, so shapes have
no false outlines. A run can be stopped and started again; it carries on where it left off
(set `--pages 46,78` to redo pages).

`publish_books.py` writes the motifs and adds them to the library, named by style and kind
("Greek Border 14"). Each book is printed differently, so cleanliness is judged against the
book's own spread: the cleaner patterns go straight into the library and the rest (hatched
shading, photographs, weak repeats) wait in Review, where the style filter finds them.
Decisions made in Review are kept when it is run again. A book pattern keeps its plate's
colours: **Use the plate's colours** (Layer > Extras) puts them on the palette.

### Chinese rug pieces

`publish_rug_pieces.py --src "<folder of plate-01.svg ... plate-99.svg>"` cuts rug parts out of
the vector tracings of *Examples of Chinese Ornament* by their shape, and files them under
**Chinese Rug Pieces**: round medallions (cut to a clean disc), the eight-point star, the lobed
cartouche and the whole-rug plates as **Medallions** (Motifs tab), and the border strips, with a
repeat found in each so they close seamlessly, as **Borders** (Borders tab). The pieces to cut
are listed at the top of the script.

On a round or rectangular rug, clicking one of these pieces puts it in its place whatever layer
is selected: a medallion goes to the Centre (Medallion) layer and a border into a Ring (Border),
added inside the others if there is none. The layer is then selected, so the next piece of the
same kind just replaces it.

Some plates are also kept exactly as they are, in their own colours, not traced:

- **Chinese Whole Rug** (Motifs tab): plates that are a whole rug, or a field with ends that makes
  one (plates 6, 18, 19, 56, 58, 66, 76, 81, 82, 85). The SVG itself is copied to `data/plates/`.
  Clicking one on a rug makes it the **Whole rug** layer, which takes the field's place. The
  other layers are hidden, not removed. A rectangle takes the plate's proportions and the plate
  is turned to lie the long way. A round rug cuts the plate to the circle. Where the plate's paper
  was removed, the rug's ground colour shows through.
- **Chinese Plate Medallion** (Motifs tab): roundels, the star and the cartouche cut from their
  plates as pictures (`data/plates/cs_m*.webp`). They go to the Centre like other medallions.

These are drawn as pictures: colour sets and line weight do not change them. In masks and relief
they count as solid line colour. The 3D view and material exports carry their own colours over
the material's light and shade.

## American holidays, seasons and regions

`gen_seasons.py` draws a set of patterns for the American year in code, built into the library by
`cells.py` like the other generated patterns. Every family name starts with **US**, so typing "US"
in the Library search shows them all, and "US Holiday", "US Region" or a holiday's name narrows it.

| Family | What is in it |
|---|---|
| US Holiday: Christmas | Snowflakes (endless, by seed), trees, baubles, candy canes, holly, poinsettias, gingerbread, stockings, bells, wreaths, gifts; snowfall and ornament tosses, candy stripe, buffalo check; garland, ornament-string and candy-cane borders |
| US Season: Winter | Snowmen, mittens, pines, hot cocoa; pine and snowflake borders |
| US Holiday: Halloween | Jack-o'-lanterns, bats, webs, spiders, ghosts, skulls, witch's hats, black cats, moons, candy corn, haunted houses, tombstones, owls; pumpkin vine, bat garland and haunted-row borders |
| US Holiday: Thanksgiving & Autumn | Maple and oak leaves, acorns, wheat, turkeys, cornucopias, pumpkins; falling leaves, harvest toss; leaf garland and wheat borders |
| US Holiday: Patriotic Days | Stars, star badges, a stars-and-stripes shield, pleated bunting fans, the Liberty Bell, a waving flag, firework bursts; stars and stripes, star field; bunting swag and star borders |
| US Holiday: Valentine's Day | Hearts, heart and arrow, roses, XO, love letters, lovebirds; heart tosses; XOXO and hearts-on-a-string borders |
| US Holiday: New Year's | Champagne toast, midnight clock, party hats, mirror ball, confetti |
| US Holiday: Mardi Gras | Fleur-de-lis, carnival masks, crowns, harlequin diamonds, bead strands |
| US Holiday: St Patrick's Day | Shamrocks and four-leaf clovers, horseshoes, gold coins, rainbows |
| US Holiday: Easter & Spring | Painted eggs (by seed), bunnies, chicks, tulips, daisies, lilies, butterflies, carrots |
| US Holiday: Cinco de Mayo & Dia de Muertos | Papel picado flags and banner, marigolds, a decorated skull, Talavera tiles, chiles and a ristra |
| US Holiday: Hanukkah | Menorahs, dreidels, the Star of David, olive branches, candles |
| US Holiday: Kwanzaa & Juneteenth | Kinara, unity cup, ear of corn, a bursting star |
| US Holiday: Lunar New Year | Lanterns, lucky coins, plum blossoms (and the Chinese families already in the library) |
| US Season: Summer & Beach, Back to School | Watermelon, sun, ice pops, sailboats, shells, palms, citrus; apples, pencils, books, notebook paper, a ruler border |
| US Quilt Blocks | Log Cabin (four settings: furrows, barn raising, light and dark, streak of lightning), Ohio Star, Sawtooth Star, Nine Patch, Churn Dash, Bear's Paw, Pinwheels, Broken Dishes, Hourglass, Flying Geese, Rail Fence, Drunkard's Path, Double Wedding Ring, Grandmother's Flower Garden, Sunshine and Shadow, Amish Bars; Dresden Plate, Lone Star, Center Diamond and a barn quilt as motifs |
| US Region: … | Pennsylvania Dutch (hex signs, distelfink, tulips), New England (anchors, ship's wheels, whales, lighthouses, rope, signal flags, Breton stripe), Western & Texas (paisley bandana, Lone Star, boots, cowhide, barbed wire), Southwest (saguaro, prickly pear, Mission tiles), Pacific Northwest (evergreens, lumberjack check, mountains), Gulf & Florida (flamingos, palms, citrus), The South (magnolias, peaches, seersucker, an iron balcony border), Hawaii (Hawaiian quilts by seed, hibiscus, monstera, plumeria, pineapples), Midwest & Plains (sunflowers, corn, barn stars) |
| US Knits: Fair Isle & Nordic | Reindeer, OXO, peerie, tree and heart bands, Nordic stars; at their best with the Knitwear material |

Everything is drawn here, not copied: there are no characters, brands or logos. Designs that
belong to particular Native peoples (the Zia sun, Navajo weaving, Pueblo pottery, Northwest Coast
formline) are left out; the Southwest and Pacific Northwest sets use plants, tiles, landscape and
cloth instead. The Day of the Dead pieces are drawn in the general manner of the celebration.

Each motif is a function drawing in its own units, so it serves as a motif (stamp), in a toss or
half-drop across a seamless tile (cell) and in a row along a border (band). Most have sliders:
seeds for snowflakes, eggs, papel picado, fireworks, Hawaiian quilts and monstera leaves; how many
and how big for tosses; repeats for borders; settings and block counts for quilts.

**Randomize** has a style for each season (Christmas, Winter, Halloween, Thanksgiving & Autumn,
Fourth of July, Valentine's Day, New Year's, Mardi Gras, St Patrick's Day, Easter & Spring, Cinco
de Mayo & Dia de Muertos, Hanukkah, Kwanzaa & Juneteenth, Lunar New Year, Summer & Beach, Back to
School, Quilt, American Regional), under "US holidays and seasons" in the style menu. Each picks
from its own families and its own palettes, which are listed under **American holidays and
regions** in the Colour panel.

**Starters** (Ctrl+K, type "Start"): ready designs to begin from: a Christmas round rug, a
Christmas sweater knit, Hanukkah and Thanksgiving table runners, a Halloween trim and tile, a
Fourth of July bunting trim, a stars-and-stripes quilt, Valentine, Easter and St Patrick's tiles,
a Day of the Dead patch, a Pennsylvania Dutch hex rug, a Log Cabin quilt, a Hawaiian quilt patch
and a nautical rectangle rug.

## Lace trims

Pick a lace preset in Material: **Net lace** (Chantilly or Leavers style), **Guipure lace** or
**Crochet lace**. The first time, this also switches the top bar to **Trim**.

- **Trim edge** cuts the tile into a border strip that tiles sideways. It has a heading band along the
  top with ladder holes and a cord, and a Scallops, Points, Fans or Straight edge along the bottom.
  Picots run along both edges. **Repeats** sets how many scallops fit across the tile.
- The pattern's zones become the parts of the lace: Ink is the raised cord (cordonnet), Fill A and
  Fill B are cloth-stitch areas, and Ground is the net. Choose Tulle net, Lace bars or Open for the ground.
- Exports add `T_<name>_Opacity.png`, and BaseColor carries the same cut-out in its alpha. Use alpha
  test (masked) in the engine. Holes in the net are real cut-outs.
- For trim sheets, set **Shape** in Export to Strip 2:1, 4:1 or 8:1. **Size** is the long side, so
  2048 at 4:1 gives 2048 x 512, and 8192 (strips only) gives up to 8192 x 1024. The strip is the
  tile laid end to end, so it still tiles sideways and every map lines up.
- In the Lit and 3D views, use **Dark** or **Light** to change the backdrop behind see-through lace.

## Your own artwork

Click **Import artwork** above the Library and choose a PNG, JPG or SVG.

- **Motif**: a single design that the layout repeats (grid, half-drop, the 17 wallpaper groups and so on).
- **Seamless tile**: the image is already one repeat. It is traced with wrapped edges so copies meet
  exactly. If the drawing itself does not match across its edges, the import says so.
- **Colours**: Detect finds up to three colours on a plain or transparent background. The darkest becomes
  Ink and the others become Fill A and Fill B, so each can get its own stitch or material. Choose
  "1, line art" for a pen drawing; enclosed areas then fill automatically, like the book motifs.
- **Keep sharp corners** suits pixel art and hard geometric shapes. **Use its colours** copies the
  artwork's colours into the palette.

Imports are approved automatically and listed under **Mine**. Hover a card and click ✕ to remove one.
Files live in `data/motifs`, `data/svg` and `data/crops` with a `u_` prefix, listed in `data/user.json`.

## Line weight

Every layer has a **Line weight** slider. At "As drawn" the motif is exactly as traced. Move it right to
thicken the lines, left to thin them; when lines get thinner the fills inside them grow to meet them,
so no gaps open up. It works on the ink outlines, so very fine lines disappear if you thin them further
than they are wide. Exports and material bakes use the same weight.

## Colour and Randomize

**Palettes.** The palette buttons are historical: colours taken from the periods the motifs come
from (Greek black-figure, Byzantine gold, Egyptian faience and so on), plus twelve after the dyes
and pigments of the world patterns below (Ajrakh indigo and madder, Kente, Kolam rice on earth,
Bogolan, Ndebele, Kuba raffia, Gzhel cobalt, Khokhloma, Rushnyk, Mezen, Shibori indigo,
Zellige, Batik sogan, Fair Isle, Andean, Jogakbo ramie, Chintz, Sakura, Morris garden). **Generate** builds a new
palette from colour theory instead. Pick a scheme beside it (monochromatic, analogous,
complementary, split-complementary, triadic or square) or leave it on Any. It works in OKLCH, where
equal steps look equally different, and assigns roles by the 60-30-10 rule: a calm Ground, Fill A
as the secondary colour, Fill B and Ink as accents, with Ink on the far side of lightness so lines
always read. Colours too vivid for the screen are pulled in by lowering chroma, so the hue stays
true. The line under the buttons names the palette and warns when Ink is too close to the ground or
two fills look alike, whichever way the colours were chosen.

**Generated patterns.** Besides the traced plates, the library holds 60 patterns computed in code
(`gen_patterns.py`), so each repeats exactly. The **Generated** filter in the library shows them.
- **Generated Geometry** (tiles): tumbling blocks, tortoise-shell hexagons, star-and-hexagon
  lattice, hemp leaf, herringbone, running bond, chevron, eight-point star and cross, ogee, wave
  fans, deco fans, houndstooth, argyle, op-art squares, linked rings, half-square quilt, triangle
  mosaic, cross-and-dot grid, diamond trellis.
- **Procedural** (tiles): Truchet arcs, diagonal maze, op-art waves, topographic contours, marbled
  bands, moire rings, spiral field, wave interference, halftone wave, stripe weave. They are built
  from seamless noise, wave sums and seeded random tiles.
- **Voronoi** (tiles): mosaic, stained glass, crackle and fine crackle, pebbles, cells and nuclei,
  organic honeycomb, angular shards (city-block distance), block cells (square distance), agate
  rings, crystal facets, packed circles, lace. Every distance wraps round the tile, so the cells
  run seamlessly across its edges.
- **Medallions** (motifs): five-, six-, eight- and twelve-point stars, nested hexagons, squares and
  triangles, twisted squares, six-, eight- and twelve-petal rosettes, sunburst, compass rose, seed
  of life, polar chequer, quatrefoil, hexagon flower, and a Voronoi-shattered disc.

**Carpets.** 19 carpet designs (`gen_carpets.py`), in three library groups. **Carpets: Persian**:
Herati (fish) field, Mina Khani, Shah Abbasi arabesque, garden panels (khesti), the Toranj
medallion, the Herati main border and the reciprocal-trefoil and pearl guards. **Carpets:
Kashmiri**: millefleur, chinar leaf trellis, Kashmir boteh, the Kashmiri medallion, Tree of Life and
a boteh border. **Carpets: Village & Tribal**: Turkmen gul, Caucasian stars, the Heriz medallion,
running-dog and Kufic borders. On a rug, the carpet styles (Design > **New from carpet style…**) build a whole
carpet in one click (field, medallion, corners, borders, colours and pile): Tabriz Herati, Isfahan
Shah Abbasi, Varamin Mina Khani, Bakhtiari Garden, Kashmir Chinar Silk, Kashmir Paisley, Tree of
Life, Heriz, Turkmen Bokhara and Kazak Stars.

A second set (`gen_carpets_world.py`) adds **Carpets: Chinese & Tibetan** (shou roundel, auspicious
clouds, key fret, waves border, tiger stripes, double vajra), **Carpets: Moroccan & Anatolian** (Beni
Ourain lozenges, Berber band, Star Ushak medallion, Lotto arabesque, kilim diamonds and zigzag band),
**Carpets: European** (Aubusson cartouche, flower sprays, rose-and-ribbon border), and Qashqai,
Gabbeh and dhurrie designs, with ten more styles: Peking, Tibetan Tiger, Tibetan Dorje, Beni Ourain
(shag), Star Ushak, Lotto, Anatolian Kilim, Qashqai, Gabbeh, Aubusson and Dhurrie. Kilim, dhurrie and
Aubusson use the new **Flat-weave** material. `python -I cells.py --only rug_` rebuilds all the
carpet designs.

Every carpet style is laid out for both shapes. Round and rectangle rugs keep their own settings:
the rug's size and edge, and each layer's place on it (ring widths, medallion size, field density,
which layers show). Switching between Round rug and Rectangle rug stores one shape's settings and
brings back the other's, so each can be adjusted on its own; the motifs and colours are shared.

**World patterns.** A further 81, from pattern traditions around the world (`gen_world.py`):
- **Florals**: ditsy print, cherry blossom, chrysanthemums, damask (a mirrored palmette in a
  half-drop), flowering vine scroll, paisley, Mughal buta, floral trellis, and a flower medallion
  motif. They share one flower builder (round, pointed and notched petals, leaves, stems) with
  seven flowers: five-petal, daisy, sakura, chrysanthemum, rose, tulip and carnation; **Flower**
  picks which one the vine, trellis and buta carry. The **Floral** style chip draws on these, the
  batik patterns and the traced lotus, palmette and rosette plates.
- **Batik** (Java): kawung (four ovals round every point, on the diagonals), parang (diagonal
  bands of S-shaped blades), ceplok rosettes (the seed picks the variant), truntum flowers.
- **Knots & Line Drawings**: kolam loops and pulli kolam web (South India), sona sand drawings and
  Lunda designs (Chokwe, Angola), Celtic knotwork and interlace panel, hexagonal Truchet, Moore
  curve, guilloche waves and a guilloche rosette. Kolam, sona, Lunda and Celtic share one model,
  Gerdes' mirror curves: a line runs diagonally between a grid of dots and bounces off mirrors set
  between them. **Turns** sets how many mirrors, **Symmetry** mirrors them (1) or also turns them
  (2), and **One line** adds mirrors where two loops cross until a single line draws everything,
  as in a sikku kolam. Celtic ribbons go over and under in turn; Lunda designs colour the small
  squares odd and even in the order the line passes through them.
- **Islamic Stars**: star patterns by Hankin's method (lines from every tile edge at the
  **Contact angle**, running until they meet), on octagon-and-square, square, hexagon,
  star-and-hexagon, twelve-fold, dodecagon, hexagon-and-square and Cairo tilings, girih ten-point
  stars (decagons and bowties) and girih strapwork; jali screens (the lines as pierced stone);
  an ajrakh block (madder stars, black lines resisted in white).
- **Tilings & Paving**: the Archimedean tilings (snub square, squares and triangles in rows,
  dodecagon-hexagon-square, hexagon-square-triangle, octagon and square, dodecagon and triangle),
  their duals (Cairo pentagons, kisrhombille, deltoidal kites, tetrakis, triakis, prismatic
  pentagons), basketweave and chevron parquet, fan cobbles, ashlar courses.
- **Lattices**: ice-ray (Chinese cracked-ice windows), sayagata, bishamon tortoise shell, kagome
  weave (each strand over one set, under the other), arrow feathers (yagasuri), fish-scale
  triangles (uroko).
- **Textiles**: tartan (a mirrored sett in 2/2 twill), gingham, twill, satin and basketweave cloth
  woven thread by thread, kente strips, bandhani tie-dye dots, Kuba labyrinth, rushnyk cross-stitch
  embroidery, Mezen borders, bogolan marks, Ndebele panels, Fair Isle bands (O and X motifs
  between small peerie bands, knitted stitch by stitch), jogakbo patchwork (Korean wrapping-cloth
  scraps with darker seam allowances), tocapu squares (Inca).
- **Key Patterns**: the xicalcoliuhqui stepped fret (Mesoamerica) and chakana stepped crosses
  (Andes), beside the Greek keys from the plates.
- **Natural**: Turing maze and spots, leopard rosettes, wood grain, veined marble.

**Finish** (Layer > Look) works a layer's pixels after it is drawn. **Ikat bleed** shifts bundles of
rows sideways, as when threads dyed before weaving land a little off, so every edge feathers;
**Bleed** sets how far. **Cross stitch** resamples the layer on a stitch grid and works each square
as an X; **Stitches across** sets the count. Both stay seamless.

**Pattern shape.** When the active layer is a generated pattern, the Layer > Look tab shows its own
shape settings: for example cell count, evenness and lead width for Voronoi, points and inner
radius for stars, tiles and line width for Truchet, contours and hills for topographic. The server
rebuilds the pattern as you move a slider (about 0.1 to 1 second); it stays exactly seamless.
- **New seed** deals a new random layout (also **S**, or double-click the tile).
- **Surprise** sets every shape setting at random.
- **Variations** shows six takes on the current pattern; click one to use it.
- **Reset** goes back to the library version.
- **Shape Lab** opens the pattern in its own view (below).

**Shape Lab.** The Shape Lab tab shows one design at a time, large and repeating, in the design's
ground and ink colours, with its own controls beside it. **Designs** holds 26 generative designs
drawn right in the browser (`app/shapes.js`), each with 4 to 7 controls of its own: grids
(rounded corners, sliding halves, shifting circles, pixel field, quarter arcs, packed blocks,
jitter squares, triangle mosaic), flow (evenly spaced flow lines, dash field, interference
lines, pulse lines, contour lines), distortion (warped, rippled and woven grids), an isometric
cube field, organic (node garden, wobbly circles, Lissajous field) and radial motifs (bar
burst, nested polygons, golden bloom, halftone sphere, noise rings, rose curves). The tiles are
seamless: they are built from repeating noise and drawn so anything crossing an edge comes back
on the other side. They redraw in a few milliseconds, so they follow the pointer. **Library**
lists the 286 library patterns that have shape settings (rebuilt by the server). Both have
search and a family filter. Drag on the pattern to
play with it: across changes the first control, up and down the second. Scroll to change how
many repeats show. It rebuilds while you drag, keeping only the latest request, so it never
lags behind.
- **←** and **→** step through the patterns; **Space** shuffles every control; **N** nudges them
  a little; **S** deals a new layout; **V** shows six variations below the pattern; **C** swaps
  ground and ink; **0** resets.
- **Use in my design** (**Enter**) puts the pattern, as set, on the current layer in the Studio.
  A live design is drawn black on white at full size and traced like imported artwork (a tile
  as a seamless tile, a radial design as a motif), so it lands in **Mine** and can be recoloured,
  laid out and exported like anything else.

A variant is saved in the project as the library id plus the changed values (for example
`cell_crackle~seed:40,n:90`), so projects, sheets and undo keep it. Randomize gives generated
patterns a shape of their own most of the time. An older MotifLoom.exe cannot rebuild patterns
and shows the library version instead.

**On the tile.** Drag moves the active layer. Scroll resizes it (repeats, for tiles and borders),
Shift-scroll turns a motif, and Alt-scroll changes the line weight. Keys, when not typing: **R**
Randomize, **S** new seed, arrows nudge the layer (Shift: further), **+** and **−** resize it,
**[** and **]** pick the layer below or above, Ctrl+Z undoes and Ctrl+Y redoes.

**Gradients.** Any layer can run its colours into second colours (Layer > Look > Gradient):
- **Type:** Linear or Radial.
- **Colours:** into the other fill, round the colour wheel, or light to dark. Colours are mixed in
  OKLab, so the middle of the gradient does not turn grey.
- **Amount,** plus the angle for a linear gradient.

The gradient is set inside each motif, so every repeat carries it and the tile stays seamless. On
tiles it runs out and back, across or down, so neighbouring cells match at their edges. Gradients
show in colour and in the albedo, but not in masks or relief.

**Styles.** The menu beside Randomize picks a style; clicking one makes a pattern in that style at
once, and Randomize keeps using it (remembered per browser):

| Style | What it makes |
|---|---|
| Any | The full mix of recipes below, the richest results |
| Minimal Geometric | One or two simple geometric motifs on a straight or square grid, two-tone colours |
| Simple Pattern | Tidy straight repeats of simpler motifs, calm colours |
| Simple Geometric | Simple geometric motifs, including kaleidoscope arrangements |
| Simple Abstract | Spirals, discs, scrolls and waves at free angles |
| Minimal Texture | Small motifs densely repeated, tone-on-tone: a texture rather than a pattern |
| Modern Pattern | Big interlocking kaleidoscopes and scale contrast in vivid colour-theory palettes |
| Simple Line Pattern | Spirals, plaits, key patterns and borders drawn in line only (fills take the ground) |
| Geometric Pattern | Rich geometric lattices, cell grounds and layered compositions |

A style chooses the motif families, how simple the motifs are (by their point count), the recipes,
layouts and density, how much each layer varies, and how the colours are made.

**Randomize** composes a tile from recipes built on three ideas that make a repeat hold the eye:
**kaleidoscope** (a large motif placed off the symmetry centre, so its turned and mirrored copies
interlock into rosettes and lattices), **depth** (a tone-on-tone underlay, just lighter or darker
than the ground, under a bold motif) and **scale contrast** (a big main motif against small
accents). A **tiling** recipe uses a generated geometric, procedural or Voronoi tile as the pattern
itself, sometimes with a small motif dotted over it. Other recipes stack borders around a field, lay a motif over a cell pattern, or scatter
two sizes of motif densely. Layers vary in size, turn, mirror, swapped fills and line weight, and
accents often get their own colour set. Accents come from the main motif's plate or family more
often than not. A short memory keeps it off the last 40 motifs and the last few families, layouts
and recipes, and a quick check re-rolls tiles that come out nearly empty or clogged. About a third
of fresh picks come from the generated set. Some layers get a gradient: most often in Modern,
least often in the minimal styles.

**Keep** beside it holds any of Layout, Motifs, Colours and Material; Material is kept unless you
untick it. Randomize remembers its last few palettes and steps away from them, and about one
generated palette in four gets a mid-tone coloured ground rather than a pale or deep one.

On a round or rectangle rug, Randomize makes the rug's build as well as its field: a medallion
of a new size (now and then none, for an allover rug), quarter medallions in a rectangle's
corners, two to four borders (a main band between matching guard stripes, sometimes a second
band), and a rectangle's edge; its proportions stay as you set them. **Keep > Rug shape** holds the build, so only the
motifs in it change.

## Colour sets: more colours, a material per layer

Every layer draws with one **colour set**. Set 1 is the usual Ink, Fill A and Fill B. Pick **2** or
**3** under Colour set in the layer controls, and that layer gets three colours of its own (Ink 2,
Fill A 2, Fill B 2, and so on), up to ten colours with the ground. Each set also has its own material
zones, so one layer can be satin stitch while another is couched gold. Layers in sets 2 and 3 show a
small number badge in the layer list.

- The Colour panel shows the extra swatches once a layer uses the set. Palette buttons, Shuffle and
  From image change the first four colours and keep the others; Generate also gives the extra sets
  matching colours (the same scheme, turned 30° around the wheel).
- The Material panel adds tabs for the extra zones. **Presets apply to** chooses whether a preset
  sets every set at once, or only one set's zones. Set 1 also takes the preset's ground.
- Exports add `T_<name>_ColorMask2.png` (and `ColorMask3`) for recolouring, laid out like ColorMask.
- Sets cost nothing when unused. A project with one set exports exactly as before.

## Materials

The Material panel turns the pattern into embroidery, cloth or stone. Pick a preset
(Embroidery, Cross-stitch, Goldwork, Appliqué, Brocade, Knitwear, Crewel wool, Net lace, Guipure lace,
Crochet lace, Rug pile, Sculpted pile, Soumak, Hooked rug, Felt (shyrdak), Jute and sisal, Loop pile, High-low,
Viscose silk, Moss, Faux fur, Tipped fur, Plush, Shag, Curly sheepskin, Velvet, Mosaic, Cloisonné, Metal inlay, Tooled
leather, Carved wood, Glazed tile, Printed cloth, Carved stone, Flat), then
change any zone under Ground, Ink, Fill A and Fill B: stitch type, angle, density, padding and
sheen. Stitch size scales every stitch together. Tile size only sets the real-world readout
(stitches per cm, Aida count) and is saved to the project file.

The **Lit** and **3D** views show the material under a movable light. In 3D, drag to turn the
model, Shift-drag to move the light and scroll to zoom. Silk and metal thread use an
across-the-thread highlight, so they shine differently from paint. The models are a draped
**Cloth**, a **Sphere**, a folded **Blanket** (two folds stacked, the print running on round
each fold and over the rounded ends), a sitting **Teddy** bear (soft parts, each mapped at true size, for plush and fur), a square
**Pillow** (full in the middle, sides drawn in and corners pointed, front and back sewn at the edge) and a
**Round rug** (seen from above, with a rounded edge).
On the blanket and rug the print is laid at its true size, so a tile covers as much as on the
cloth and nothing is stretched; picking a model also moves the camera to suit it.

Stitch counts are whole repeats per tile and every blur wraps, so material maps tile exactly and
look the same at 1024 and 4096. A 1K preview bake takes 0.2 to 0.8 s. While a slider moves, the
preview bakes at half size, then once more at full size when you stop. A 2K export bake takes about 3 s.

### Fur and plush

**Faux fur**, **Tipped fur**, **Plush** and **Shag** are drawn strand by strand: tens of thousands of hairs (or a
few thousand thick plied strands for shag), each laid into the maps over the ones beneath it, so
the colour, normal, height and roughness maps all show real strands. Each strand takes the colour
of the pattern under its root, so a leopard or zebra print reads as printed fur. Fur hairs gather
into locks that lean their own way and draw together at the tips; shag strands lie every which way.
On the Ground tab, **Comb** sets the way the fur lies (90° is straight down the tile), **Length**,
**Curl** and **Hairs** (or **Strands**) set the rest. Fur has two coats: a dense, soft underfur and
sparse, longer, glossier **Guard hairs** over it. **Tips** frosts the hair ends toward a **Tip
colour**, as in silver fox (the Tipped fur preset). **Root thickness** sets how thick each strand is
at its base and **Tip thickness** how far it narrows toward the end (100% keeps it the same width,
as shag yarn does; low values give fine pointed hairs). To comb by hand, open **Stitch and fur
direction** and paint in the Lit view or on the 3D model (in 3D a plain drag paints and Alt-drag or right-drag turns the model; strokes show green, with arrows the way you drew them; **Fade** sets how softly their pull falls off toward the brush edge; switch to **Edit** to click a stroke, drag its handles to bend it, drag the line to move it, change its Brush and Fade, reverse it or delete it; **Hide curves**, or H, hides the guides while you judge the fur, showing only the stroke you are drawing or editing): the fur lies the way you drag, so strokes make partings,
swirls and coats that flow around a motif.

**Animal furs**, a group of their own under the material presets, set the coat of 25 animals
from how each is built (length, underfur density, guard hairs, gloss, crimp, tipped or banded
hairs), and also set that animal's natural colours: Ground is the main coat, Ink the dark
markings, Fill A the pale chest or belly, Fill B a second shade. They come in four families, each
fur with its own Softness and Depth: Sleek and short (Mink, Sable, Seal, Sheared beaver, Rex
rabbit, Chinchilla); Patterned (Tiger, Leopard, Zebra, Cat, Cowhide), which bring their markings
with them in the Painter panel (tiger stripes, rosettes, stripes, patches; Seal its spots); Long and
lofty (Red fox, Arctic fox, Coyote, Grey wolf, Raccoon, Brown bear, Long-haired dog, Highland
cattle); Wool and curls (Angora rabbit, Persian lamb, Mongolian lamb, Shearling, Mohair, Suri
alpaca). Seal and Cowhide are crisp and flat, Chinchilla and Angora the softest, Bear, Wolf and
Highland cattle the deepest. In Painter's Fur list each family has its own heading. They are starting points: lengths are given for a 30 cm tile.
Each hair takes the colour of the pattern under its root, so on a busy pattern the coat streaks.
The animal furs (all but the woolly Curly locks ones) are drawn as a real pelt: a woolly underfur
under long guard hairs that follow one smooth flow, gather into locks with shadowed gaps (each
animal sets how much they clump), lie over each other like shingles, taper to points and carry a
pale or dark tip band, all drawn anti-aliased. Clumps come in two sizes, as in XGen and Houdini
grooms: hairs gather into small clumps and the small clumps into locks, and a few guard hairs fly
away from both. The panel's **Clumps**, **Small clumps** and **Flyaways** sliders (shown for these
furs) set them, and Clump painted on a groom adds to Clumps where it is painted. Sleek coats (seal, cowhide) lie flat and even;
coats with no guard hairs (chinchilla, rex, angora) are all underfur.
**Length** is in real millimetres (the longest hairs: guard hairs, or the locks): the panel measures
the model (`fur_bake.mjs --meshinfo`: its surface per unit of its UV layout, in its own units, told
apart by its height, or set by **Model height**) and turns the millimetres into the fur's own length
for one tile, so the hair keeps its length however the fur is tiled or groomed. Layers made before
keep their exact length until it is changed. Density under 0.8 thins an animal coat until the skin
shows dark between its hairs; Frosted tips over 0.65 lengthen the pale band and frost the underfur
too (the presets, all at or inside those, bake as before).
**Body (from the model)**: five settings that let the coat respond to the body under it, worked out
from the model's own mesh (`tools/bodymaps.mjs`; no maps need baking in Painter). **Gravity**: long
hair hangs, falling toward the ground on the flanks and under the belly, more the longer it is.
**Body variation**: length, thinning and clumps vary in patches laid out on the body in 3D, so they
run straight across UV seams. **Creases** (occlusion, by rays cast against the whole model, eyes and
all): in armpits, between the legs and under the chin the fur is shorter, flatter, matted, darker at
the root, with a deeper AO. **Edge wear** (curvature against the body's own roundness): on ear rims,
paw edges and the nose bridge the fur wears short and thin, in folds it parts and clumps. **Thin
parts** (thickness, by rays inward): ears and tail tips carry sparser, shorter fur. They work on the
model's own layout, so moving one above 0 turns Seamless on; at 0 (the default) a layer bakes exactly
as before. The maps are made once per mesh (about 3 s) and kept. The Fur groom view's live fur does
not show them; the bake does.
**4. Make realistic (AI)**: an AI finishing pass on the baked fur, run by MiniMax H3 image edit in a
local ComfyUI (`tools/fur_realistic.mjs`, workflow `tools/comfy/h3_fur_realistic.json`; nothing
leaves the machine). The bake is lit with its own Normal and AO so it reads as a photo, its edges
padded (wrapped for a tiling coat, mirrored on the model's UVs) and sent in one piece at the map's
own resolution: H3 is native at about 16 MP, so a 4096 map plus its border (4352 px, 19 MP) goes in
one go; maps over 4096 go in cross-faded pieces, and small ones are scaled up to at least 4 MP. H3
is asked for a photo of the real thing, keeping the markings, the direction and the swirls; **Looks
like** says what that is: Plush toy (a stuffed toy's soft synthetic pile, whatever its pattern),
Real animal, Faux fur fabric, Rug pile, or your own words. Auto takes an animal's coat for the
animal presets and faux fur for the rest; the choice is kept with the project. Its photo is used as the hair itself (folded across the edges of a
tiling coat, so it still tiles), with its broad colour (a 16 px blur)
pulled back to the bake's, so painted colours and markings stay. **Realism** blends from the plain
bake (0) to that (1). Normal, Height, Flow and the rest stay as baked; the plain colour is kept as
`T_Fur_BaseColor_baked.png` and the AI photo as `T_Fur_AIPhoto.png`. It never runs by itself:
press **Make realistic (AI)** when the groom is done. It works on the full-size bake only; if that
is still coming (or the last bake was a preview or a smaller stage), it waits for it, then runs. A
new bake shows the plain colour again until you press it once more. On a groomed coat the seams are mended as soon as the AI's map comes in: the AI paints each
UV island on its own, so the colour on the two sides of a cut is pulled together from the groom's
mesh, and the band outside each island takes the other side's pixels. It takes about 1.5 min at 4096 (on an RTX 5090), less for
smaller maps; while the hair and the layout of the markings stay the same, a change of
colour or Realism only re-tints, in a moment. If ComfyUI is not running it is started from the
ComfyUI portable folder (`MOTIFLOOM_COMFY`, or the usual places) and left running; it needs the
H3 image-edit models installed.
Every fur type (faux fur and Plush, Shag, Curly and the animal coats) has every setting: each fur
engine reads them all, in its own terms (on Curly, Clumps is how tight a lock is, Small clumps how
close its fibres stay and Flyaways how many stray), and each default keeps a coat as it was made.
As on the Motif Loom Hair panel, the furs also have **Length variation**, **Curl size** (the
length of a wave), **Lift** (hairs standing up off the skin), **Spread** (how far each hair strays
from the flow), **Whorls** (swirls in the flow), **Patchiness** (bare patches), **Opacity** (how
solid each hair is, so the skin shows through), **Colour variation**, **Greys** (a share of grey
and white hairs), **Roughness**, **Groomed** (a kept coat: even lengths, few strays, flyaways or
swirls), **Combed** (laid flat along the comb) and **Skin shadow** (how dark the skin between the
hairs reads); their defaults keep a coat as it was before they existed. The hair panel's Fade has
no fur match: it shortens hair down the sides of a head, which needs to know where the head is.
**Softness** (Coarse to Silky, 0.6 by default) sets how much of each hair shows: soft fur has finer
hairs, lighter gaps, less shade from hair to hair and normals that follow the coat's shape more than
each hair's edge (0 is the old, wiry look). **Depth** (0.5 by default) is the layering at the size of the locks,
apart from Softness: the gaps between locks go dark, each hair darkens toward the skin, and the
locks stand out in the normals and the AO map, so a soft coat still reads deep. The shine is
streaky, as on real fur (each strand a little smoother or rougher than the next, the tips rougher),
and the Fuzz layer takes the coat's own colour, standing in for hair's second, tinted highlight.
Each full bake also writes **Strand ID** (a random grey per strand) and **Root** (dark at the root,
white at the tip) maps, as hair-card textures carry them; in Painter they are in the shelf under
Motif Loom Fur, to use as masks for strand-to-strand colour variation or root-to-tip changes. Full
bakes in Painter now also write the Flow and Anisotropy maps (only the full bakes, not the previews). In Painter the fur also gets a stronger Fuzz layer
(0.85 by default) and an Anisotropy map, so the highlight runs along the groom as on real fur.
Markings always lie as Painter tiles them, in the groom view and in the bake; combing moves only
the hair. (Stripes that followed the hair were tried and removed.)
In the Painter panel every number is a slider with a box beside it: drag for quick drafts, or
type an exact value and press Enter for the full bake.
The ↺ beside each one puts back the default (the fur preset's value; it lights up only when you
have changed it), and **Reset fur** puts the whole fur back to its preset: every slider, the
colours, markings, seed, matting and fuzz. The groom, tiling and resolution stay.
**Seamless on the model** (in the panel, on for new fur layers): a tile repeated over the UVs lies
the same way on every island, so where two islands meet at a seam turned against each other, the
hair points two ways and the cut shows, and no amount of joining can hide it. With this on, a fur
you have not groomed is combed over the model from its mesh instead: from the head toward the tail
along the body and down the legs, face and flanks (the comb laid flat on the surface, so it is the
same on both sides of every seam). A model that mirrors left to right (across x or z) is combed
as mirror images on both sides; one that stands upright, like a toy or a figure, has its hair falling
down and a little toward the back (it is taken to face +z). The map is drawn as one map over the whole model with Tiling tiles of fur
across it (Resolution goes to 4096), and the seams are joined as below. Groom… takes over when you
comb it yourself; Remove groom (or unticking it) goes back to the repeated tile.
On a groomed or seamless fur the hair is the same real size on every UV island, however the layout
is scaled (`tools/uvscale.mjs`): where an island is laid out small for its size on the model (often
the head), its hairs are drawn shorter, finer and more of them; where one is given extra room (often
the legs), longer and fewer. Only the size is evened out: a stretched or skewed layout still
stretches the hair, and locks and swirls keep their size in the layout.
On a groomed or seamless fur the map covers the whole model with Tiling tiles of fur across it,
so its hairs are that many times smaller in the map than on a tile; the normals' strength and the
softening blurs (colour, height, AO) are scaled with it, so the light matches the colour as it does
on the tile (before, the normals came out about twice as steep and crunchy).
**Seams are taken care of automatically** on a groomed fur (`tools/seams.mjs`). The fur is drawn
flat on the UV layout, so a hair reaching the edge of a UV island used to stop there and the cut
showed as a line on the model. From the model's mesh (mesh.obj beside the groom; the panel writes
it), the baker finds every seam, works out how the island across it lies against this one, and
gives each pixel just outside an island a portal to the same point on the other side. Before
drawing, the band outside each island takes the other side's groom (the way the hair lies, length,
density, clumps) and markings, so hairs grow on over the cut; after drawing, hairs that crossed
are carried home onto the other island (the higher hair on top, so they overlap the seam as real
fur does), and the band outside takes the other side, so Painter's sampling and mipmaps show the
same fur on both sides. It costs about a tenth of a second; `"seams": false` in the settings turns
it off.
**Markings tools** in the groom view, for the face and anything the made pattern does not give:
**Stripe** draws a stripe along your stroke (with lazy mouse), swelling in the middle and tapering
to points at both ends, as wide as the brush (Alt-draw cuts a gap through the stripes instead);
**Ink** paints the markings colour (eye rims, nose, ear backs); **Pale** paints the pale colour
(white cheeks, muzzle, the spots over the eyes, belly), with stripes still showing through it;
**Clear marks** clears the made markings back to the plain coat so you can draw your own (Alt brings
them back). All of them mirror, undo, and are saved with the groom (Bake to Painter and Save groom…)
as a 1024 px layer over the UV layout. Brush sizes are now measured on the model's surface, so a
brush by the edge of a UV island no longer reaches into another island.
**Solid coat**, under the presets whenever the ground is fur, shag or curly locks, colours Ink and
every Fill like the ground for one even coat (Undo brings the colours back).

**Curly sheepskin** (ground **Curly locks**) draws sheepskin and Mongolian lamb: each lock is a
bundle of fine fibres twisted round one path that is crimped into coils, and toward the tip the
fibres fan apart and stray into wisps, over a soft undercoat of short fluff. **Crimp** sets how
tight the curls are (high for tight ringlets, low for loose waves), **Wispy ends** how far the
tips split, **Fibre thickness** and **Locks** the fibre size and how many locks there are. In 3D
the strands along the outline coil the same way.

**Matting**, under Wear, presses patches flat along one
sweep and clumps them, as where fur has been sat or slept on. Each zone has its own **Length** too, so a
motif can be sheared shorter or left longer than the ground. On the 3D model the brush can also paint
**Length** (below 1× shorter, as on paws, face and inner ears; up to 2× longer) and **Density** (fewer
strands), each on that model only (every part of the Teddy keeps its own paint), shaping the 3D preview. In 3D, fine strands also stand out along the model's outline, so the coat breaks
the silhouette instead of ending in a smooth edge. A Printed zone on a fur ground dyes
the hairs. The strands are the same at every map size, so a preview matches its export; a 4K fur
bake takes about 8 to 12 s.

In the 3D view the fur is drawn as 16 stacked shells, each keeping only the strands that reach its
height and fading them out near the tips, so the coat has depth, a soft edge, and glows where it
is lit from behind.

A fur export adds two maps and a strand file:

| File | What it holds |
|---|---|
| `T_<name>_FurLength.png` | How high the strands stand at each pixel (white = the full fur length, given in cm in the project file). For shell or fin fur shaders in Unreal and Unity. |
| `T_<name>_FurFlow.png` | The way the hair lies: R = x (right), G = y (down the texture), 0.5 = no lean. Feeds the shader's comb or flow input. |
| `<name>_strands.json` | Every strand of one tile: 8 points (u, v, height), its colour, tip mix, radius and whether it is a guard hair. |

`tools/blender_motifloom.py` grows real hair from the strand file: a hair-curves object with every
strand coloured and frosted, on a plane of the tile's real size wearing the exported material
(Principled Hair BSDF, so it renders in Cycles and EEVEE):

    blender --python tools/blender_motifloom.py -- exports/<name> --fur 2x2

or `ml.grow_fur(folder, tiles=(3, 2), keep=0.5)` from Blender's Python (keep grows a share of
the strands, for a lighter viewport). Tested in Blender 5.1.

**Velvet** is a pile too short to see, so it is all in the light: a soft directional sheen, with
**Crush** for the pressed swirls of crushed velvet. **Sculpted pile** is a carved carpet: each
zone's **Pile height** cuts its tufts shorter or leaves them longer (the Ink lines sink in, Fill A
stands up), and cut-down pile shows its darker base. Rug pile zones have the same slider.

**Rug constructions.** On a rug the Material panel shows only rug materials (switch to **All
materials** for the rest). Besides Rug pile, Flat-weave, Sculpted pile and the long piles:
**Soumak** (wraps round the warps, each row slanting the other way: a fine herringbone rib),
**Hooked rug** (loops of wool or rag strips pulled through burlap, the backing showing between),
**Felt (shyrdak)** (cut felt shapes edged with a twisted cord), **Jute and sisal** (a chunky
basket weave of plied natural cords; brings natural fibre colours), **Loop pile** (Berber: uncut
loops in rows, flecked), **High-low** (the pattern as cut tufts standing above a ground of low
loops), **Viscose silk** (a fine pile with a strong sheen along the rug) and, as an experiment,
**Moss** (soft cushions of sprigs; brings greens). Each wrap, loop, cord block or sprig takes one
colour of the pattern, as it is made.

**Wear** starts with **Fuzz**: soft patches of tone and loose fibres lying on the cloth, which break up the
too-even look of a baked texture. It is on (50%) for fabrics and off for hard surfaces. Wear also adds dirt in the grooves, sun fade, fraying edges and broken stitches, pilling, tarnish on
metal and broader colour variation. **New pattern** reshuffles where it falls.

**Stitch direction**: tick "Paint direction", then drag on the Lit view along the way the threads should
run. Satin, crewel wool and couched gold follow the strokes. **Clear** removes them.

The Material buttons show baked swatches from `app/icons/`. After adding or changing a preset, refresh them with
`node tools/make_material_icons.mjs` and then `python -I tools/make_material_icons.py`. Layout, patch and trim-edge
icons are drawn live by the engine.

**+ Save** stores the current material, and optionally its colours, as a team preset in
`data/presets.json`. Share that file to share presets.

With any preset other than Flat, Export writes:

| Map | Contents |
|---|---|
| `T_<name>_BaseColor.png` | Thread and cloth colour |
| `T_<name>_Normal.png` | DirectX or OpenGL, as chosen |
| `T_<name>_Height.png` | Normalised height, for displacement or parallax |
| `T_<name>_Roughness.png`, `_AO.png`, `_Metallic.png` | Metallic only when a zone is couched gold |
| `T_<name>_ORM.png` | R = AO, G = roughness, B = metallic (Unreal packing) |
| `T_<name>_ColorMask.png` | How much of each zone ends up in every pixel: R ink, G fill A, B fill B. A is grout (mosaic, tile) or opacity (lace) |
| `T_<name>_ColorMask2.png`, `_ColorMask3.png` | The same for colour sets 2 and 3, when a layer uses them |
| `T_<name>_Shade.png` | Brightness relative to the flat palette colour, halved (0.5 means unchanged) |
| `T_<name>_Opacity.png` | Lace, trims and patches only |
| `T_<name>_Wear.png` | R dirt, G fade, B fraying and pilling, when Wear is used |
| `T_<name>_Variation.png` | Soft mask to tile at a different scale in the engine, when Variation is used |

### Recolouring in the engine

One export gives any colourway:

    flat   = ground*(1-R-G-B) + ink*R + fillA*G + fillB*B      (R, G, B from ColorMask)
             + ink2*R2 + fillA2*G2 + fillB2*B2, with R2+G2+B2 also taken off the ground weight
                                                               (from ColorMask2; set 3 the same way)
    flat   = mix(grout, flat, ColorMask.A)                     (not for cut-out materials)
    colour = flat * Shade * 2                                  (display space; in linear: flat * (2*Shade)^2.2)

Grout is (0.64, 0.62, 0.58). Checked against fresh bakes in a second palette: within 2 of 255 for every material.
With two colour sets the rebuild is as close as with one (median 1 of 255 at 512 px, in the Studio and in Blender).

## Patches, batch export and trim sheets

- **Patch** (top bar) makes one decal with a merrowed border and a stitch line: Circle,
  Oval, Shield, Square, Diamond or Hexagon. It does not tile and exports with Opacity.
- **Batch export** (Export dialog) writes every ticked material in every ticked colourway, one folder each.
- **Trim sheet** (Export dialog) stacks up to 8 trims in one square texture. Add each trim with
  "Add current as a row". The sheet's JSON lists each row's UV range.

## Game engines and DCC tools

| Tool | File | Tested |
|---|---|---|
| Blender | `tools/blender_motifloom.py` | Yes, Blender 5.1 render: DirectX and OpenGL exports match exactly, recolour (with colour sets) and lace cut-outs work |
| Unreal Engine 5 | `tools/unreal_motifloom.py` | Yes, UE 5.6 headless: textures, both materials and the instance build correctly, with Ink2, FillA2, FillB2 parameters for colour sets. Not viewed in a lit viewport |
| Substance Painter | `tools/substance_painter_motifloom.py` | Yes, Painter 2026: imports an export into a folder layer (OpenPBR channel names, a Fuzz layer for fur; Height left out when a Normal map is there, as it would double the relief), and the Fur generator panel below |
| Unity (Built-in, URP) | `tools/unity/Editor/MotifLoomImporter.cs` | No, Unity is not installed (the recolour window lists colour-set colours when the export has them) |

**Fur generator in Substance Painter.** The Painter plugin adds a **Motif Loom Fur** panel
(Motif Loom > Fur generator) that works like a generator: pick one of the 30 furs, set Length,
Curl (Crimp on curly locks), Density, Guard hairs, Thickness, Tip width, Frosted tips, Comb angle,
Matting, Seed, the coat, markings, pale and tip colours, and Markings (stripes, tiger stripes,
spots, rosettes, patches) with their size and **Markings angle**. Tiger stripes are drawn as real
stripes: separate bands that taper to points, many forked into a Y, some doubled, with the odd
broken stripe or dash; the Seed gives a different tiger. They turn to any angle and still tile
(on a tiger they run round the body, so turn them to suit the model's UVs); the other markings
turn in quarter turns. **New fur layer** adds a folder with the fur fill; with
**Update as I change settings** on, each change re-bakes that layer. One baker stays running and
keeps the drawn hairs, so it is interactive: while a slider is dragged it shows quick drafts at
512 (about 0.7 s each), and letting go bakes the full size (about 4 s for fur, 9 s for curly locks
at 2048; 1024 is a quarter of that). A colour change only recolours the hairs (under 2 s at 2048).
A groomed fur is one map over the whole model rather than a tile repeated Tiling times, so the
panel raises Resolution to the texture set's (up to 4096) when a groom is attached: at 2048 on a
4096 set it would be several times coarser than the tiled coat and look soft and blocky.
The animal furs draw their hairs on all but two of the CPU's threads (`tools/fur_worker.mjs`:
each thread draws one band of rows, with the same result as one thread; `MOTIF_THREADS=1` turns it
off): a whole groomed model at 2048 went from about 20 s to about 4 s on 16 cores. Every full bake
comes in stages: a quick preview (512, about half a second; 1024 for a 4096 bake, about a second,
as a groom spread over the whole model needs that much to show), then 2048 for a 4096 bake (about
4 s), then the full size; the status line says where the time went (reading your painting, the
bake, loading into Painter). A new change (another preset, a slider) stops a bake still running
and starts again at once, so flipping presets never waits for an old 4096 bake. Letting go of a slider goes
straight on from its last draft to the next stage. **Clumps** and **Small clumps** also round each
lock up and shade the partings between locks (and vary the tone lock to lock), so they show on short,
sleek coats too, where the underfur used to hide them. The maps are
compressed on several threads at once, and the baker keeps its full-size noise between bakes.
**Tiling** and **Fuzz** change at once. The settings are saved in the project per layer:
select the layer and press **Edit selected** to carry on. It bakes with Motif Loom's own fur through
`tools/fur_bake.mjs` (needs Node.js) into `exports/_painter_fur/`; the first time it asks where the
motif-loom folder is. `node tools/fur_bake.mjs --list` lists the furs, and `node tools/fur_bake.mjs
settings.json outdir` bakes one without Painter (`--serve` keeps it running for the panel).
Each layer keeps one set of textures: later bakes overwrite the files and Painter reloads them, so
the project does not grow with every change. Save the project in Painter yourself (File > Save).

**Grooming fur on the model.** With a fur layer selected, **Groom…** in the panel exports the
project's mesh and opens the **Fur groom** view (`app/groom.html`) in its own window (Edge or
Chrome in app mode, no tabs or address bar; the default browser if neither is found). It cannot
sit inside a Painter panel: Painter's built-in web view has no GPU, so the live fur would not
draw. Motif Loom's server is started for it if it is not running. Start with **Guide lines**:
draw a few lines on the model and the whole coat flows their way; a short flick with the same tool
lays a single arrow, for a small turn. (Flow arrows used to be a tool of their own; they are now
part of Guide lines, and grooms made with them load and edit as before.) The flow is the smoothest one
along the model's surface that matches every arrow, so the hair bends evenly from arrow to arrow,
crosses UV seams, and an arrow only reaches what it is joined to (one leg does not turn the other);
a separate piece of mesh with no arrow of its own follows the nearest arrows. Drag an arrow's
dot to move it and its head to turn it; click its dot to select it, then set its **Reach** (how
far along the surface it holds the hair; shown as a ring) or press Delete to remove it. With
Mirror on, its mirror image follows. Brush strokes are kept as turns from the flow (like an
operator stacked on the arrows), so arrows and guide lines still steer combed fur: move or add one
and the combing turns with it. Clumps gather round scattered centres, across the way the hair
lies, so they read as locks rather than a grid. **Guide lines** do the same along a whole stroke: draw down the back or round a
shoulder and the hair follows the curve (the line becomes a row of small arrows along it); click a
line to remove it. Lines mirror, undo, save and load like arrows. Guide and parting lines are
drawn with a **Lazy mouse** as in ZBrush (set in the panel, 30 px at first): the line follows a
point on a string behind the pointer, and is then eased smooth along its length, so it comes out
smooth. **Show guide lines** (or **H**) hides them all to look at the fur; picking a flow
tool shows them again.

**Hair cards** (in the groom view) give the fur real volume and a broken outline, the way games do:
thin strips standing off the skin, each textured with a clump of hair on a transparent background.
They are built the way game hair is: one sheet of 8 clumps, dense on the left to sparse on the
right (Base, Volume, Clumps, Thin clumps, Flyaways), and the cards go on in layers that use them in
turn, each with one width: a dense, short, low base near the skin (34%), volume (30%), distinct
clumps (20%), thin clumps (9%), then longer, lifted flyaways that break the outline (7%). Each card
grows the way the hair lies, as long as the hair is (Length brush), lifted by Fluff and wider where
clumped, and long hair gets more cards. The sheet is drawn neutral grey and each card takes the
fur's colour at its root through its vertex colour, so stripes, pale areas and painted colours
carry onto the cards; the vertex colour also darkens cards deep in the coat and toward the root,
lightens the top and varies a little card to card, so the repeats of one sheet do not show. Show
hair cards previews them live.

Card settings: a **Preset** (As made, Short fur, Long fur, Plush, Game budget), then **Cards**,
**Length**, **Width**, **Lift**, and the shape: **Segments** (points along each card, 2 to 16; two
triangles each), **Follow** (how far a card follows the guide lines and combing along its whole
length: each card walks along the surface and turns with the coat where it is, so long cards wrap
round shoulders; 0 grows straight on from the root), **Droop** (how fast it falls back toward the
skin), **Taper**, **Twist** (turns about itself root to tip), **Messy** (random turn off the flow),
**Length var.**, **Root depth** (sinks the root into the skin), **Off skin** (keeps cards off the
skin where the body curves under them, so the skin never cuts a card into dark slivers; raise it
for long, low cards), **Curl** (the fur's Curl as a wave along the card, growing in from the root),
**Clumping** (cards gather toward shared centres where the fur clumps; clumped cards also lie
together and taper more), **Budget** (most triangles: past it, fewer cards, each layer keeping its
share) and **Seed**. Each card has its own random numbers, so more cards add cards and leave the
others where they were. The **Layers** table sets each layer's share, length, width and lift, and
its box shows or hides the layer (export takes only the layers shown).

The **Cards** brushes act on the cards only, never on the baked fur: **Card density** (more cards
here, Alt fewer) and **Card length** (longer, Alt shorter); Erase takes them back too. The **Card**
tool picks single cards: click one (its outline shows), drag to bend it (the tip follows the
pointer, the root stays, each segment keeps its length), Delete or Alt-click removes it, and Reset
card shape or Undo all card edits put them back. Hand edits stay put when other card settings
change: each is matched to the card that now grows nearest where it was. The card settings,
painting and edits are saved with the groom (Bake to Painter and Save groom…) and kept in the
browser between visits; they undo with Ctrl+Z. **Export cards…**
saves a zip: the cards as an OBJ in the model's own coordinates (vertex colours on the v lines), its
material, and the sheet's maps: colour with alpha, Normal (OpenGL), Depth, Root and Strand ID, with
a README. Multiply the vertex colour into Base Color, use the alpha as opacity (alpha test about
0.4, or dithered), two-sided, and keep the Painter fur textures on the body under them as the cap. As in ZBrush, **Shift**-drag smooths
with any tool in hand and **Alt**-drag does the opposite of the brush (Comb the other way, Part in
to the line, Smooth roughens, Clump and Fluff take it out, Length cuts, Density fills in, Freeze
unfreezes); right-drag turns the model and Shift + right-drag moves the light. **Parting lines** are drawn the
same way, where the hair should part (down the spine, round the face): the flow on each side is
worked out on its own, with a clean edge along the line, and arrows on one side no longer bend
the other; past the line's ends the coat joins up again. Arrows are saved with the groom and can be moved later. **Freeze** paints areas (shown blue) that the
brushes and arrows then leave alone, such as the face or paws; Alt-drag unfreezes, and the
freeze is saved with the groom. **Save groom…** writes the groom to a file (your Downloads folder) and
**Load groom…** brings one back: on the same model everything returns (brushes, arrows, freeze);
on another model only the flow arrows carry over, each moved onto the nearest point of the new
surface, since brush work is painted on the UVs. The brushes then refine it,
drawn live on the GPU so each stroke shows at once: **Comb** (lay the hair the way you drag), **Part** (hair falls away from the
line), **Smooth**, **Noise**, **Twist** (whorls; Alt twists the other way), **Clump**, **Fluff**
(lift), **Length** (drag grows, Alt-drag cuts), **Density** (drag thins, Alt-drag fills back;
both can paint an exact value instead) and **Erase**, with Size and Strength, Mirror X, undo and
redo. **Colour by** shows the coat by direction, length or density (green is as made, blue shorter
or thinner, red longer). Matting shows in the groom view too; on a groomed coat the mats only sway
the hair a little off the groomed direction, so high Matting no longer hides the grooming.

**Paint in Painter** (in the panel) grooms the amounts with Painter's own brushes instead. It adds
four user channels to the texture set (Fur length, Fur density, Fur clump, Fur fluff) and a
**Fur groom (paint the masks)** folder above the fur, holding fill layers **Longer**, **Shorter**,
**Thinner**, **Clump** and **Fluff**, each with a black mask. Paint a mask white where you want
that change (stencils, symmetry, pressure and the rest work as usual); a moment after you stop,
the panel exports the amounts (`painted.png` and `painted_fluff.png`, 512 px, beside the groom)
and re-bakes the fur by itself. Direction still comes from the browser groom, if there is one,
and the painted amounts are laid on top of it (length and density multiply, clump and fluff add).
The browser groom view shows the painted amounts too.

**Fur colours** are painted the same way, into a fifth user channel, **Fur colour** (RGB). The
folder holds **Colour 1**, **Colour 2** and **Colour 3**: fill layers that each carry one fur
colour (change it in the layer's Properties, Fur colour), with a black mask. Paint a mask white
where the fur takes that colour (a toy's brown body, white belly, pink ears); duplicate a Colour
layer for more colours. **Fur colours (paint here)** is a paint layer for painting the Fur colour
channel directly, with the brush's Fur colour switched on in its Material. Each hair takes the
colour painted at its root, with the coat's shading, tips and markings on top. Unpainted fur keeps
the panel's Coat colour (the folder's base fill follows it). The folder switches off every other
channel, so painting there never touches the fur's own maps. To see the colours while painting,
show the Fur colour channel in the viewport (Painter's channel view); the fur re-bakes when you stop. A notice at the bottom of Painter's window
(and a moving bar in the panel) shows each step: painting noticed, a quick 512 px preview (about
1 s), then the full bake. While a layer in the groom folder is selected the panel also checks for
changes every 1.5 s (never mid-stroke), since Painter does not always report mask strokes.
Only the texture set being groomed gets fur; the rest of the model shows plain grey, so texture sets
that share UV space do not paint into each other. **Hair size** sets how many tiles of fur span the
UVs (more, finer). **Bake to Painter** saves the groom (`groom.bin` beside the mesh in
`exports/_painter_fur/groom/`), and the panel bakes the layer from it, with every hair lying, growing,
thinning, clumping and lifting as groomed (about 7 s at 2048), then reports back to the view. A
groomed layer's maps cover the mesh's own UVs; **Remove groom** goes back to the tiling coat. The
colours, markings and sliders stay in the panel and the groom view follows them.

Each file explains how to run it. Unreal and Blender get a recolour material whose palette colours are
parameters. Unity gets an editor tool that bakes a recoloured BaseColor.

## Review rules

Nothing appears in the Studio until approved. Pages 0088 and 0089 (swastika studies) are hidden from
Review by default. The motif also occurs on other plates and in four-arm whirls, which detection
cannot recognise, so approvals need a human eye.


## Motif Loom Hair (human hair in Painter)

Human hair on skin, kept apart from the fur: its own panel (`tools/substance_painter_motifloom_hair.py`,
Window > Motif Loom Hair), its own baker (`tools/hair_bake.mjs`) and engine (`app/hair.js`).
Eyebrows, moustache, beard and stubble, scalp, chest, arm, leg and back hair grow hair by hair
over the skin, at their real size (the model's scale turns millimetres into pixels everywhere),
and go on as one layer masked by the hair itself, so the skin shows between hairs.

- **Zones**: tick a zone and press **Paint**: it gets a channel of its own and a white fill on
  that channel alone, shown through a black mask, under a black "Zone base" (a new channel starts
  white all over in Painter). Paint the mask white where the hair grows (soft edges thin it);
  **Update** reads the painting again. Zones from the first version (paint layers, which paint
  every channel at once) are kept, hidden and renamed, when you press Paint again.
- **Anatomy** (`app/hair_anatomy.js`): each zone is laid out like the real thing, from the zone
  itself on the model:
  - *Eyebrows*: head (inner end, hairs grow up), body (lower hairs rise outward, upper ones lie out
    and down over them, meeting along a spine), tail (out and down, narrowest and sparsest);
    shorter and sparser at the ends, flat but for the head.
  - *Beard and moustache*: the mouth and chin are found from the zones; densest on the
    moustache and chin, thinning up the cheeks, patchy at the upper cheek and the connectors
    beside the mouth; down the cheeks and forward, straight down at the sideburns, back toward
    the throat under the jaw and down the neck; the moustache down and out from the middle.
  - *Scalp*: a whorl at the crown (clockwise), forward at the front, down the sides, down and
    in at the nape; a soft hairline.
  - *Chest*: from a node on the upper sternum (up above it, down below), densest in the middle,
    a trail down the belly. *Arms*: converge on the elbow from above and below, denser on the
    outer side. *Legs*: down and out, sparse on the inner thigh and behind the knee. *Back*:
    down and out at the shoulders, down and in lower.
- **Kept or natural**: **Groomed** takes a zone from natural (soft, patchy edges with stray hairs
  past them, uneven lengths) to maintained (a clean line where the zone ends, trimmed even, in
  line); **Combed** brushes brows up, combs beards and moustaches down, slicks the scalp back;
  **Patchiness**, **Whorls** (S-curves and swirls in the grain) and **Fade** (a clipper fade down
  the sides and back) round it off.
- **Presets** by how the hair is worn: brows natural, fine, bushy, shaped, brushed up; stubble 1,
  3 and 7 days (about 0.4 mm of growth a day), short boxed (lined), full natural, full groomed;
  moustache stubble, natural, chevron, walrus; scalp shaved, buzz #1 (3 mm) and #2 (6 mm), crew
  cut (faded), short textured, short coily; chest sparse to hairy and trimmed; arm, leg and back
  hair from vellus to hairy, shaved legs. Densities are real: brows about 100 hairs per cm², a
  beard 50 to 90, scalp about 200, body hair 5 to 35.
- Every control is a slider with a value box and a reset: density, length and its variation,
  thickness, groomed, combed, patchiness, whorls, fade, curl and curl size, lift, direction,
  spread, clumping, opacity, colour and its variation, greys, lighter tips, skin shadow and
  roughness.
- **Character height**: hair is grown at its real size, so the model's scale matters. Left at 0
  it is guessed from the units; a stylised or oddly scaled character gets its height here. The
  status line says how tall the model reads, and how many hairs each zone grew.
- Layers: the group "Motif Loom Hair" holds **Hair** (colour, normal, roughness, masked by the
  hairs themselves) and under it **Skin shadow** (the follicles' tint under short hair: base
  colour only, so it never makes the skin shinier or bumpier).
- **Hair Groom view** (`app/hairgroom.html`, like XGen or Ornatrix): **Groom…** beside a zone
  opens the model in its own window with the hair drawn as real strands, from the same engine
  Painter bakes with. Brushes: **Comb**, **Part**, **Smooth**, **Length** (Shift: trim), **Density**
  (Shift: thin, down to none), **Lift**, **Clump**, **Curl**, **Freeze** (protects an area) and
  **Erase** (back to as it grows), with size, strength, mirror (X), undo and redo; Alt-drag or
  right-drag turns, middle-drag pans, the wheel zooms, F frames the zone. Each zone's groom is a
  map over the layout (`groom/<zone>.bin`, see `app/hair_groom_data.js`) laid over the anatomy, so
  whatever is not brushed keeps growing as that part of the body grows; **Send to Painter** bakes
  it onto the hair layer (the panel watches `groom/bake.json`). Hairs are stiff in the bake as in
  the view: each leaves its root the way it is combed and turns only slowly further along. The
  panel runs its own Motif Loom server for the view, on port 8766.
- **Guide curves** (as XGen or Ornatrix guides): the **Guide** tool lays a curve along the skin
  where you drag; the **Shape** tool drags its points, each in the screen's plane at its own depth,
  so orbiting and pulling lifts the hair off the skin, bends it back or over (a quiff, beard bulk,
  hair standing up). A selected guide has its own **Reach** (how far its pull spreads) and a
  **Lift** that turns it up off the skin about its root; Delete removes it, Ctrl+Z undoes. Hairs
  near a guide take its shape in 3D, blended between guides by distance and turned a little each,
  with their own curl; further away the brushes and the anatomy have them. Guides are saved per
  zone (`groom/<zone>.guides.json`); the bake writes them into the groom (direction, length and
  how far the hair stands up), and exported curves keep their full 3D shape.
- **Curves out**: Export curves (USD) writes the hair as curves (`groom/hair_<zone>.usda`,
  BasisCurves with widths and colours, in the model's units) for Maya (XGen and Ornatrix guides),
  Houdini, Blender or Unreal; a lower density gives guides rather than every hair.
- Maps: BaseColor, Opacity (the layer's mask), Normal (DirectX), Roughness, Height and Flow, in
  `exports/_painter_hair/<project>/maps/`. UV seams: hair crossing a seam is laid over the other
  side (each pixel there taking its share, where the other side has fewer pixels for the same
  skin), the band outside each island shows the other side under it, and the rest is padded.
