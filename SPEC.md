# Plate Sheet: specification

This is the contract. Code and tests follow it. A change in behaviour starts here, then gets a test, then code.

Every requirement has an id. A test for it carries the same id at the start of its name. [test/spec.test.js](test/spec.test.js) fails when a requirement has no test and is not marked (manual).

---

## Purpose

We turn one sliced gcode file into one sheet: a black and white isometric line drawing of the parts as they lie on the print bed, with the print facts at the side, exported as an A4 landscape PDF.

It runs in the browser from a single HTML file. Nothing is uploaded and nothing is installed.

> [!IMPORTANT]
> **Nothing is assumed about the printer.** Bed, front, sizes and settings are shown only when the gcode states them. A missing fact is left out, never filled with a default.

---

## Terms

- **Chain**: one unbroken run of extruding moves.
- **Outer wall**: a closed chain the slicer labels as the outside wall of the part.
- **Slab**: neighbouring layers with the same outline, merged into one solid.
- **Support block**: one connected clump of support paths, seen over all layers.
- **Patch**: the part of the bed shown in the Close-up view, cut on the bed grid.
- **Primitive**: one drawing instruction of the sheet, in paper millimetres.
- **Detail**: a group of primitives that one switch turns on or off.

---

## Requirements

### READ, the gcode reader

- **READ-1** Moves are read from `G0`, `G1`, `G2` and `G3`, with absolute or relative positions and extrusion. Arcs are cut into short lines.
- **READ-2** The feature labels of PrusaSlicer, SuperSlicer, OrcaSlicer, Bambu Studio, Cura and Simplify3D map to one set: outer wall, inner wall, overhang, skirt or brim, support, tower, fill, custom.
- **READ-3** Every print fact comes from the file or is left out. A row without a value does not appear.
- **READ-4** Temperatures come from the slicer's settings comments. Without them they come from the heating commands `M104`, `M109`, `M140`, `M190`.
- **READ-5** Binary gcode (`.bgcode`) is recognised and refused with a message that says what to do.
- **READ-6** The filament that goes into supports is summed from the moves the slicer labels as support. A file with such moves has supports on, whatever its settings comments say.

### SHAPE, from toolpaths to solids

- **SHAPE-1** The outer walls of a layer give its outline. Loops inside a loop are holes.
- **SHAPE-2** Neighbouring layers with the same outline, within 0.03 mm, merge into one slab.
- **SHAPE-3** Parts follow the slicer's object labels. Without labels, layers that touch form one part. A part size is the toolpath size plus the line width, when the file states the width.
- **SHAPE-4** On the first layer, brim and skirt are told apart: brim loops sit against the part, a skirt stands clear of it.
- **SHAPE-5** When the file has no wall labels, only the outer shell of every layer is used (no holes), and a loop that stands more than 1 mm clear of everything inside it is treated as a skirt.
- **SHAPE-6** Support paths are open lines, not walls. Per layer they are painted onto a 0.4 mm grid, and lines that lie about 2 mm apart or closer grow together. Every connected area, seen over all layers, is one support block. It reaches from the height where most of it starts to its highest layer. Files without labels have no support blocks.

### VIEW, the line drawing

- **VIEW-1** One isometric view from the front left, above the bed. Lines hidden behind or under a part are not drawn.
- **VIEW-2** The small steps of a sloped surface are not drawn layer by layer. Real steps and edges are.
- **VIEW-3** A support block is drawn as a dashed box in the accent colour: its outline at the top, its outline at the bottom, and its two outer side lines. A block lower than 0.6 mm gets the top outline only. Support boxes are drawn through the parts. They hide nothing and nothing hides them.

### SHEET, the page

- **SHEET-1** One A4 landscape page, 297 x 210 mm, with a frame. The drawing sits centred in the free area. Nothing leaves the frame.
- **SHEET-2** The drawing uses the largest common drawing scale that fits. The scale is stated on the sheet.
- **SHEET-3** Two views: **Close-up** (default) shows a patch of the bed around the parts and states where the patch sits. **Whole bed** shows the full bed with its size.
- **SHEET-4** Bed outline, grid, bed notes and front arrow appear only when the file states the bed shape.
- **SHEET-5** Every detail has a switch. A switch removes its own detail and nothing else. With every side block group off, the side block is gone and the drawing gets the room.
- **SHEET-6** Black, white and grey, and one accent colour: blue, for the support boxes and, while they show, for the Supports line of the side block. Nothing else is coloured.

### OUT, screen and PDF

- **OUT-1** The on-screen SVG and the PDF come from the same primitives. The PDF is one page, vector, with the standard Helvetica fonts and nothing embedded.
- **OUT-2** Text from the file (names, titles, values) cannot break the SVG or the PDF.

### APP, the page around it

- **APP-1** The build gives one HTML file that loads nothing from the network.
- **APP-2** (manual) Open or drop a gcode, change the title, the view and the switches, export the PDF. See [Manual checks](#manual-checks).
- **APP-3** The title starts as the file name without its extension and without the settings tail a slicer adds.
- **APP-4** (manual) The preview can be zoomed. Fit shows the whole sheet. Zoomed in, the sheet scrolls inside the work area and the zoom controls stay where they are. A new file starts at Fit.
- **APP-5** (manual) The side column follows the order of the work: open a file, set it up, export. It shows the name of the open file, or that the example plate is shown. Export PDF stays visible at the bottom of the column however far the switches are scrolled. One line says that files stay on the computer.
- **APP-6** (manual) A text field and the switch that shows it are one control. With Title off, the title field is disabled.
- **APP-7** The defaults are Close-up with every detail on. Each group of switches can be set all on or all off in one step, and Reset brings the defaults back.

---

## Details and their switches

The page sends these keys in `show`. A key that is missing counts as on.

```json
{
  "bed": "bed outline",
  "grid": "bed grid",
  "bedNotes": "bed size (Whole bed) or patch position (Close-up)",
  "front": "front arrow",
  "brim": "brim and skirt lines",
  "supports": "support boxes, dashed, blue",
  "dims": "width, depth and height of every part",
  "title": "title, top left",
  "fileTab": "file name tab, top right",
  "print": "side block group Print",
  "settings": "side block group Settings",
  "temperatures": "side block group Temperatures",
  "parts": "side block group Parts",
  "file": "side block group File",
  "sheet": "side block group Sheet"
}
```

## Primitives

`sheet.build` returns a flat list. Units are paper millimetres, y points down. `g` is grey from 0 (black) to 1 (white). `c` is an optional colour, `[r, g, b]` with each part from 0 to 1. A line or a text that has it is drawn in that colour instead of its grey. `tag` names the detail.

```json
[
  {
    "k": "segs",
    "a": [10, 10, 20, 10],
    "w": 0.15,
    "g": 0,
    "dash": [0.7, 0.5],
    "tag": "skirt"
  },
  {
    "k": "poly",
    "a": [10, 10, 20, 10, 20, 20],
    "w": 0.34,
    "g": 0,
    "tag": "outline"
  },
  {
    "k": "text",
    "x": 14,
    "y": 19,
    "s": "IR Harness",
    "size": 15,
    "anchor": "start",
    "bold": false,
    "bg": false,
    "g": 0,
    "tag": "title"
  }
]
```

A `poly` can carry `dash` too.

Tags in use: `grid`, `bed`, `skirt`, `brim`, `edge`, `support`, `outline`, `bednote`, `front`, `dim`, `frame`, `title`, `tab`, `side`.

---

## Manual checks

Run these in a browser after a change to [src/ui.js](src/ui.js) or [src/page.html](src/page.html).

1. **Open**: `npm run build`, open `dist/index.html`. The example plate shows.
2. **Load**: drop [fixtures/demo.gcode](fixtures/demo.gcode) on the page. The sheet changes and the note line is empty.
3. **Switch**: turn every switch off and on. Only its detail goes and comes back.
4. **Export**: press Export PDF. A PDF downloads and looks like the screen.
5. **Zoom**: press + until the sheet is larger than the work area. It scrolls, the zoom controls do not move. Press Fit. The whole sheet shows again.
6. **Flow**: the column shows the file name under Open gcode. Scroll the switches. Export PDF stays at the bottom.
7. **Title**: switch Title off. The title leaves the sheet and the title field is greyed out.
8. **Groups**: press None on a group, then All. Press Reset. Every switch is on and the view is Close-up.
9. **Supports**: with the example plate the Supports switch is greyed out. Open a gcode sliced with supports. Dashed blue boxes show where they are, and the Supports line in Settings is blue too. Switch Supports off: the boxes go and that line turns black, nothing else changes.

---

## Out of scope

- Editing the plate, slicing, or sending a print.
- More than one gcode per sheet.
- Colour, apart from the one accent of SHEET-6.

Known gaps and next steps are in [TASKS.md](TASKS.md).
