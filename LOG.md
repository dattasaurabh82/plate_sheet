# Log

Newest at the bottom. One entry per sitting: what was done, what was decided, where it stopped.

---

## 2026-12-07

- Questions and answers on form, shape source, slicers, plate details, side block, sheet and view. Recorded in [CONTEXT.md](CONTEXT.md).
- Built the pipeline: reader, shapes, isometric view with hidden line removal, sheet layout, SVG and PDF.
- Checked by eye on two PrusaSlicer 2.9.7 files for a Prusa MINI: a 2 part plate and a 7 part plate. Part sizes matched the slicer's own footprints.
- Added the Close-up view. On the full 180 mm bed the small parts were too small to read.
- Second round: Close-up became the default, every detail got a switch, the controls moved into a side column.
- Restructured for spec driven work: plain ES modules, a build without dependencies, a made-up demo plate, tests named by requirement id, [SPEC.md](SPEC.md), [TASKS.md](TASKS.md), [AGENTS.md](AGENTS.md), a GitHub Pages workflow.
- Verified: `npm test` passes, 24 tests. `npm run build` writes `dist/index.html`. Load, switches and PDF export checked in Chrome from the built file.
- Not done: no git repo yet, no license, Pages not switched on, other slicers unchecked. All listed in [TASKS.md](TASKS.md).
- Next: T-01 and T-02, then T-04.

## 2026-12-08

- The repo is on GitHub: `dattasaurabh82/plate_sheet`, with the Pages workflow and an MIT `LICENSE`.
- Checked on the Mac: `npm test` passes, 24 tests, and `npm run build` works.
- Added the license to the README, closed T-01, recorded the repo in [CONTEXT.md](CONTEXT.md).
- Not done: GitHub Pages is still off. Its source has to be set to GitHub Actions (T-02).
- Next: T-02, then T-04.
- Built the page tasks T-13 to T-16: zoom (Fit, 100 to 300 percent) with fixed controls, the side column in three parts (Open gcode and file name, scrolling switches, pinned Export PDF with source link), the Title field tied to its switch, All/None per group and Reset.
- Added `App.defaults()` as the single source of the defaults, with test `APP-7`. `npm test` passes, 25 tests. Browser check run in Chrome from the built file.
- GitHub Pages is on and the page is live. The workflow actions are pinned to commit SHAs and run on Node 24.
- The status box at the top of the README is gone and stays gone.
- Next: T-04.
- Looked at AI control: an API, a command line tool, a local MCP server and WebMCP. Decided to keep it a simple website for now. Findings are in [CONTEXT.md](CONTEXT.md), the ideas are parked in [TASKS.md](TASKS.md) as P-01 and P-02.
- Supports. The reader already labelled support paths and the shape builder dropped them. Now every clump of support is one block and shows as a dashed box drawn through the parts: READ-6, SHAPE-6 and VIEW-3 in [SPEC.md](SPEC.md). The Drawing group has a Supports switch, greyed out for a file without supports. Settings states the support filament, and says `drawn dashed` while the boxes show.
- A mock came first, on two real plates sliced with supports. Splitting a clump by height gave 40 to 50 small boxes on one plate and read as smudges. One box per clump gave 8 to 11 and reads well. The owner picked that one.
- Tests are in [test/support.test.js](test/support.test.js). They build their own made-up plate with supports, [fixtures/make.js](fixtures/make.js) is unchanged. `npm test` passes, 30 tests. Browser check run in Chrome from the built file: switch, greyed out state, export, Reset and the group buttons.
- Support boxes are blue now, the one accent colour of the sheet: SHEET-6 and VIEW-3 changed in [SPEC.md](SPEC.md), a primitive can carry a colour `c`. Black dashes had competed with the part's edges on a busy part. The owner chose blue from a mock. Settings says `drawn in blue`.
- The Supports line in Settings is blue while the boxes show. It replaces the words `drawn in blue`, the owner asked for the colour to do the talking.
- Not done: the picture `assets/app.png` in the README still shows the page without the Supports switch.
- Next: T-17 and T-18, then T-04.
