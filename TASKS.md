# Tasks

Open first, done after. Related tasks sit next to each other. The format and the way of working are in [AGENTS.md](AGENTS.md).

---

## Open

### Repo and hosting

- [ ] **T-03** Decide whether a real part replaces the made-up example plate
  - Files: fixtures/, test/
  - Notes: tests rely on the sizes of the demo parts. Keep the made-up plate for tests if the example changes.

### Other slicers

- [ ] **T-04** Check real files from OrcaSlicer, Bambu Studio and Cura
  - Spec: READ-2, READ-3, READ-4
  - Files: src/parse.js, src/meta.js, fixtures/make.js, test/read.test.js
  - Done when: each slicer has a fixture style in `make()` that mirrors a real header, and its facts are read
  - Notes: so far only PrusaSlicer 2.9.7 files were checked by eye. Never commit the real files.
- [ ] **T-18** Check supports from other slicers, and tree supports
  - Spec: READ-2, SHAPE-6
  - Files: src/parse.js, src/geom.js, test/support.test.js
  - Notes: only the grid supports of PrusaSlicer 2.9.7 were checked by eye. Never commit the real files.
- [ ] **T-05** Read the line width for Cura and Orca so part sizes are true
  - Spec: SHAPE-3
  - Files: src/meta.js, test/read.test.js
- [ ] **T-06** Tell a brim from the part in files without wall labels
  - Spec: SHAPE-5
  - Files: src/geom.js, test/read.test.js
  - Notes: today the brim shows as a one layer flange and counts into the part size.
- [ ] **T-07** Support binary gcode
  - Spec: READ-5
  - Notes: needs a spec change first. Today it is refused with a message.

### Drawing

- [ ] **T-08** Smooth round holes that run through a vertical wall
  - Spec: VIEW-2
  - Files: src/render.js, test/sheet.test.js
  - Notes: they show as fine steps, slightly dotted. Same for the sloped edge of a rib.
- [ ] **T-09** Keep outer wall loops that are all overhang
  - Spec: SHAPE-1
  - Files: src/parse.js, src/geom.js, test/read.test.js
  - Notes: a loop labelled overhang from start to end is dropped today, which can leave a notch on that layer.
- [ ] **T-10** Draw thin walls that the slicer prints as one open line
  - Spec: SHAPE-1
  - Files: src/geom.js, test/read.test.js

- [ ] **T-17** Split a support box where its height jumps
  - Spec: SHAPE-6, needs a spec change first
  - Files: src/geom.js, test/support.test.js
  - Notes: a box runs from where most of a clump starts to its highest point, so it can be taller than the real support. A first try that split a clump by height gave 40 to 50 small boxes on a real plate and read as smudges. Split only on a clear step, and keep the count low.

### Sheet

- [ ] **T-11** Numbered callouts with a size list for crowded plates
  - Spec: new requirement under SHEET
  - Notes: with many parts the size lines get busy. Needs a spec change first.
- [ ] **T-12** Other paper: A3 and portrait
  - Spec: SHEET-1
  - Notes: needs a spec change first.

### Parked

Do not start these without the owner saying so. The reasons are in [CONTEXT.md](CONTEXT.md), under `2026-12-08`.

- [ ] **P-01** One API function, a command line tool and a local MCP server on top of it
  - Notes: needs a spec change first. Rules a prototype showed: read only gcode files by absolute path, write only PDF, never overwrite unless asked, finish a running export before exit, return numbers and our own words only, never text copied from the gcode.
- [ ] **P-02** WebMCP tools on the hosted page
  - Notes: only worth it once browsers ship it without a flag or a trial token.

---

## Done

- [x] **D-01** Gcode reader: moves, arcs, feature labels, object labels (READ-1, READ-2)
- [x] **D-02** Print facts from slicer comments, heating commands as fallback (READ-3, READ-4)
- [x] **D-03** Layer outlines, slabs, parts, brim and skirt (SHAPE-1 to SHAPE-4)
- [x] **D-04** Files without wall labels: outer shells, skirt set aside (SHAPE-5)
- [x] **D-05** Isometric view with hidden lines removed and a thick outer outline (VIEW-1, VIEW-2)
- [x] **D-06** A4 sheet, scale, Close-up and Whole bed, part sizes placed where the view is free (SHEET-1 to SHEET-4)
- [x] **D-07** A switch for every detail (SHEET-5)
- [x] **D-08** SVG preview and vector PDF from the same primitives (OUT-1, OUT-2)
- [x] **D-09** One file build, example plate, page with open, drop, switches and export (APP-1 to APP-3)
- [x] **D-10** Spec, tasks, tests tied to requirement ids, Pages workflow
- [x] **D-11** MIT license: `LICENSE`, badge and section in the README (was T-01)
- [x] **D-12** Zoom the preview: Fit, 100, 150, 200, 300 percent, controls fixed over the work area (APP-4, was T-13)
- [x] **D-13** Side column in the order of the work: Open gcode, file name, switches, pinned Export PDF and source link (APP-5, was T-14)
- [x] **D-14** Title field and its switch as one control (APP-6, was T-15)
- [x] **D-15** All or none per group, Reset, `App.defaults()` as the one source of defaults (APP-7, was T-16)
- [x] **D-16** GitHub Pages is on and the workflow deploys the page (was T-02)
- [x] **D-17** Supports: one dashed box per clump with its own switch, support filament in the side block (READ-6, SHAPE-6, VIEW-3)
- [x] **D-18** Support boxes in blue, the one accent colour of the sheet (SHEET-6, VIEW-3)
