# Context

What this project is for and what was decided. Decisions are dated. The contract itself is in [SPEC.md](SPEC.md).

---

## What and why

We wanted a sheet to keep next to a print: how the parts lie on the plate, and the settings they were sliced with. A gcode file already holds both. So the tool reads the gcode and draws the sheet, with no slicer and no CAD file in the loop.

The look is a technical line drawing: one isometric view, black on white, facts in a block at the side.

## Where it lives

- Local: `~/Documents/tools/plate_sheet`
- Public repo: https://github.com/dattasaurabh82/plate_sheet
- Live page: https://dattasaurabh82.github.io/plate_sheet/

---

## Decisions

### `2026-12-07`, first round

- **Form**: a web page in one HTML file. Drop a gcode, see the sheet, export a PDF.
- **Shape source**: the gcode only. No STL or 3MF. The shape is rebuilt from the outer wall of every layer.
- **Slicers**: any. Labels of the PrusaSlicer family and Cura are read. A file without labels gets a simpler drawing.
- **On the plate**: bed outline, grid, bed size, front marker, brim and skirt, part sizes.
- **Bed facts only from the file.** Printers differ. Nothing about the bed is hardcoded or guessed.
- **Side block**: print, settings, temperatures, parts, file, sheet.
- **Sheet**: A4 landscape. One drawing, centred. One gcode, one page.
- **View**: fixed isometric, from the front left.

### `2026-12-07`, second round

- **Default view is Close-up.** Whole bed stays as a switch. On a large bed small parts get too small to read.
- **Every detail can be switched off.** Not everyone needs everything.
- **Spec driven.** Spec, tasks and tests are laid out so a planner can hand single tasks to a worker and check them. See [AGENTS.md](AGENTS.md).
- **Public and hosted.** The repo goes public on GitHub and the page is served by GitHub Pages.
- **Name**: `plate_sheet` for the folder, Plate Sheet on the page.
- **Credit**: the drawing style that inspired this is named in the footer of [README.md](README.md) only. Not in the spec, not in the app.
- **Example data**: the example in the app is a made-up plate from [fixtures/make.js](fixtures/make.js). Real project gcode is not committed.

### `2026-12-08`

- **License**: MIT.
- **Repo**: `dattasaurabh82/plate_sheet` on GitHub, branch `main`. The page is live at https://dattasaurabh82.github.io/plate_sheet/
- **README**: no status or note box at the top. The owner removed it.
- **Page, after a look at how people would use it**: the column follows the work (open, set up, export), the open file is named, Export PDF is pinned at the bottom, the preview can be zoomed, the title field and its switch are one control, groups have None / All, and Reset brings the defaults back.

- **It stays a simple website.** No API, no command line tool and no MCP server for now. We looked at letting an AI drive it and decided against it for the moment.
- **What the look showed**, for whoever picks this up later:
  - The hosted page cannot be an API. GitHub Pages only serves files, so anything an AI calls without a browser has to run with Node on the user's machine.
  - A local MCP server without dependencies is doable. A prototype of about 130 lines exported a correct PDF and worked with the official MCP client. It was not kept.
  - WebMCP works behind a flag in Chrome, but it is still a trial, it needs a token for normal visitors, and it cannot carry the gcode file.

- **Supports are drawn as dashed boxes**, one per clump of support, through the parts. The owner chose this from a mock on two real plates.
- **Why not solid support bodies**: supports sit under the part. In the fixed view they would be hidden almost everywhere, on the checked frames 94 to 100 percent of the support lies inside the part's own outline. Dashed lines are the usual way to draw hidden things.
- **Why one box per clump**: splitting a clump by height gave 40 to 50 small boxes on one plate and read as smudges. One box per clump gave 8 to 11.
- **The boxes are blue.** They were black at first. On a busy part the black dashes competed with the part's own edges, so supports got the one colour on the sheet. Red reads like an error mark and cyan is too faint on white. The Supports line of the side block is blue as well, as the key to the boxes. Everything else stays black, white and grey.

---

## Open questions

- [ ] Whether a real part should replace the made-up example plate.
